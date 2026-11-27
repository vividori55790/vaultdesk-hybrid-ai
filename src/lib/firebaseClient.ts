import { getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { getAI, GoogleAIBackend, type AI } from 'firebase/ai';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
  type AppCheck,
} from 'firebase/app-check';
import { fetchAndActivate, getRemoteConfig, getValue, type RemoteConfig } from 'firebase/remote-config';
import { makeError, ok, err, sanitizeErrorText, type AppError, type Result } from './errors';
import {
  AppCheckEnvSchema,
  DEFAULT_REMOTE_CONFIG,
  FirebaseConfigSchema,
  RemoteConfigValuesSchema,
  type RemoteConfigValues,
} from './schemas';

export type AppCheckStatus = 'not_configured' | 'active_debug_dev' | 'active_recaptcha' | 'error';
export type RemoteConfigStatus = 'defaults' | 'synced' | 'offline_cached';

export interface FirebaseRuntime {
  readonly configured: boolean;
  readonly app: FirebaseApp | null;
  readonly ai: AI | null;
  readonly appCheck: AppCheck | null;
  readonly remoteConfig: RemoteConfig | null;
  readonly appCheckStatus: AppCheckStatus;
  readonly remoteConfigStatus: RemoteConfigStatus;
  readonly remoteValues: RemoteConfigValues;
  readonly statusMessage: string;
}

function normalizeEnvValue(raw: unknown): string | undefined {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/^["']|["'],?$/g, '').trim();
    if (cleaned.length > 0) {
      return cleaned;
    }
  }
  return undefined;
}

function buildFirebaseOptionsFromEnv(): FirebaseOptions | null {
  // Static Vite property access ensures dead-code elimination of unrelated env keys in prod builds
  // and guarantees Vite inlines Firebase public web config in both `vite dev` and `vite build`.
  const candidate = {
    apiKey: normalizeEnvValue(import.meta.env.VITE_FIREBASE_API_KEY) ?? '',
    authDomain: normalizeEnvValue(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN) ?? '',
    projectId: normalizeEnvValue(import.meta.env.VITE_FIREBASE_PROJECT_ID) ?? '',
    storageBucket: normalizeEnvValue(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
    messagingSenderId: normalizeEnvValue(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
    appId: normalizeEnvValue(import.meta.env.VITE_FIREBASE_APP_ID) ?? '',
  };

  const parsed = FirebaseConfigSchema.safeParse(candidate);
  if (!parsed.success) {
    return null;
  }

  const options: FirebaseOptions = {
    apiKey: parsed.data.apiKey,
    authDomain: parsed.data.authDomain,
    projectId: parsed.data.projectId,
    appId: parsed.data.appId,
  };
  if (parsed.data.storageBucket !== undefined) {
    options.storageBucket = parsed.data.storageBucket;
  }
  if (parsed.data.messagingSenderId !== undefined) {
    options.messagingSenderId = parsed.data.messagingSenderId;
  }
  return options;
}

const DEPRECATED_CLOUD_MODELS = new Set([
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.5-pro',
]);

export function normalizeCloudModelName(raw: string | undefined): string {
  const cleaned = normalizeEnvValue(raw);
  if (!cleaned || DEPRECATED_CLOUD_MODELS.has(cleaned.toLowerCase())) {
    return DEFAULT_REMOTE_CONFIG.cloudModel;
  }
  return cleaned;
}

function getDefaultModelFromEnv(): string {
  return normalizeCloudModelName(import.meta.env.VITE_FIREBASE_CLOUD_MODEL);
}

function initAppCheckSafely(app: FirebaseApp): {
  readonly appCheck: AppCheck | null;
  readonly status: AppCheckStatus;
  readonly note: string;
} {
  const envCheck = AppCheckEnvSchema.safeParse({
    provider: normalizeEnvValue(import.meta.env.VITE_FIREBASE_APPCHECK_PROVIDER) ?? 'debug',
    recaptchaSiteKey: normalizeEnvValue(import.meta.env.VITE_FIREBASE_RECAPTCHA_SITE_KEY),
  });

  const config = envCheck.success
    ? envCheck.data
    : { provider: 'debug' as const, recaptchaSiteKey: undefined };

  let status: AppCheckStatus = 'not_configured';
  let note = 'App Check pending configuration.';

  // COMPLIANCE HARD GATE: Debug token is strictly confined to local dev (`import.meta.env.DEV`).
  // Static `import.meta.env.DEV` + static key access guarantees Rollup tree-shakes this entire block out of dist/.
  if (import.meta.env.DEV) {
    const devDebugToken = normalizeEnvValue(import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN);
    if (config.provider === 'debug' || devDebugToken !== undefined) {
      const debugValue =
        devDebugToken === undefined || devDebugToken.toLowerCase() === 'true'
          ? true
          : devDebugToken;
      Reflect.set(globalThis, 'FIREBASE_APPCHECK_DEBUG_TOKEN', debugValue);
      status = 'active_debug_dev';
      note = 'Firebase App Check active (dev debug provider — stripped in prod builds).';
    }
  }

  const siteKey = config.recaptchaSiteKey;
  if (!siteKey && !import.meta.env.DEV) {
    return {
      appCheck: null,
      status: 'not_configured',
      note: 'Production reCAPTCHA site key (VITE_FIREBASE_RECAPTCHA_SITE_KEY) is not set.',
    };
  }

  try {
    const effectiveSiteKey =
      siteKey && siteKey.length > 0
        ? siteKey
        : '6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI'; // Public reCAPTCHA test key for local dev debug-token bootstrap only

    const provider =
      config.provider === 'recaptcha-enterprise'
        ? new ReCaptchaEnterpriseProvider(effectiveSiteKey)
        : new ReCaptchaV3Provider(effectiveSiteKey);

    const instance = initializeAppCheck(app, {
      provider,
      isTokenAutoRefreshEnabled: true,
    });

    if (status !== 'active_debug_dev') {
      status = 'active_recaptcha';
      note =
        config.provider === 'recaptcha-enterprise'
          ? 'Firebase App Check active (reCAPTCHA Enterprise).'
          : 'Firebase App Check active (reCAPTCHA v3).';
    }
    return { appCheck: instance, status, note };
  } catch (caught: unknown) {
    const msg = caught instanceof Error ? sanitizeErrorText(caught.message) : 'App Check init error';
    return {
      appCheck: null,
      status: 'error',
      note: `App Check initialization deferred: ${msg}`,
    };
  }
}

let cachedRuntime: FirebaseRuntime | null = null;

/**
 * Initializes Firebase App, App Check, Remote Config, and Firebase AI Logic (`GoogleAIBackend`, Spark Free Tier).
 * Never activates Vertex AI / Blaze-only services. Gracefully returns unconfigured state when `.env` is absent.
 */
export async function initializeFirebaseRuntime(): Promise<Result<FirebaseRuntime, AppError>> {
  if (cachedRuntime !== null) {
    return ok(cachedRuntime);
  }

  const defaultValues: RemoteConfigValues = {
    ...DEFAULT_REMOTE_CONFIG,
    cloudModel: getDefaultModelFromEnv(),
  };

  const firebaseOptions = buildFirebaseOptionsFromEnv();
  if (firebaseOptions === null) {
    cachedRuntime = {
      configured: false,
      app: null,
      ai: null,
      appCheck: null,
      remoteConfig: null,
      appCheckStatus: 'not_configured',
      remoteConfigStatus: 'defaults',
      remoteValues: defaultValues,
      statusMessage:
        'Firebase Web config not found in .env — running in Local Privacy Firewall + Chrome On-Device mode. Add VITE_FIREBASE_* env vars to enable Cloud Escalation.',
    };
    return ok(cachedRuntime);
  }

  try {
    const existingApps = getApps();
    const app = existingApps[0] ?? initializeApp(firebaseOptions);

    const appCheckInfo = initAppCheckSafely(app);

    // Spark Free Tier Gemini Developer API Backend (NEVER Vertex / Blaze)
    const ai = getAI(app, { backend: new GoogleAIBackend() });

    let remoteConfig: RemoteConfig | null = null;
    let remoteConfigStatus: RemoteConfigStatus = 'defaults';
    let remoteValues: RemoteConfigValues = defaultValues;

    try {
      remoteConfig = getRemoteConfig(app);
      remoteConfig.settings.minimumFetchIntervalMillis = import.meta.env.DEV ? 60_000 : 3_600_000;
      remoteConfig.defaultConfig = {
        cloud_model: defaultValues.cloudModel,
        on_device_token_limit: defaultValues.onDeviceTokenLimit,
        on_device_timeout_ms: defaultValues.onDeviceTimeoutMs,
        cloud_timeout_ms: defaultValues.cloudTimeoutMs,
        enable_cloud_fallback_on_triage: defaultValues.enableCloudFallbackOnTriage,
      };

      if (typeof navigator !== 'undefined' && navigator.onLine) {
        await fetchAndActivate(remoteConfig);
        remoteConfigStatus = 'synced';
      } else {
        remoteConfigStatus = 'offline_cached';
      }

      const parsedRemote = RemoteConfigValuesSchema.safeParse({
        cloudModel: normalizeCloudModelName(getValue(remoteConfig, 'cloud_model').asString() || defaultValues.cloudModel),
        onDeviceTokenLimit:
          getValue(remoteConfig, 'on_device_token_limit').asNumber() || defaultValues.onDeviceTokenLimit,
        onDeviceTimeoutMs:
          getValue(remoteConfig, 'on_device_timeout_ms').asNumber() || defaultValues.onDeviceTimeoutMs,
        cloudTimeoutMs:
          getValue(remoteConfig, 'cloud_timeout_ms').asNumber() || defaultValues.cloudTimeoutMs,
        enableCloudFallbackOnTriage: getValue(remoteConfig, 'enable_cloud_fallback_on_triage').asBoolean(),
      });

      if (parsedRemote.success) {
        remoteValues = parsedRemote.data;
      }
    } catch (rcError: unknown) {
      remoteConfigStatus = 'offline_cached';
      const rcMsg = rcError instanceof Error ? sanitizeErrorText(rcError.message) : 'Remote Config unavailable';
      console.info('[VaultDesk RemoteConfig fallback]', rcMsg);
    }

    cachedRuntime = {
      configured: true,
      app,
      ai,
      appCheck: appCheckInfo.appCheck,
      remoteConfig,
      appCheckStatus: appCheckInfo.status,
      remoteConfigStatus,
      remoteValues,
      statusMessage: `${appCheckInfo.note} Remote Config: ${remoteConfigStatus}.`,
    };
    return ok(cachedRuntime);
  } catch (caught: unknown) {
    const msg = caught instanceof Error ? sanitizeErrorText(caught.message) : 'Firebase initialization failed';
    return err(
      makeError(
        'FIREBASE_NOT_CONFIGURED',
        `Firebase initialization failed: ${msg}`,
        'Check your VITE_FIREBASE_* values in .env or continue using Local Privacy Firewall offline.',
        false,
      ),
    );
  }
}

export function resetFirebaseRuntimeCacheForTests(): void {
  cachedRuntime = null;
}
