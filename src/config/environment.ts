import { resolveStripeConfiguration } from './stripe';

const REQUIRED_KEYS = [
  'DATABASE_URL',
  'TWILIO_ACCOUNT_SID',
  'TWILIO_AUTH_TOKEN',
  'TWILIO_VERIFY_SERVICE_SID',
] as const;

const REQUIRED_PRODUCTION_KEYS = [
  'ACCESS_TOKEN_SECRET',
  'CORS_ORIGINS',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'DRIVER_APP_BASE_URL',
] as const;

const INSECURE_SECRET_VALUES = new Set([
  'replace_with_a_long_random_secret',
  'transpo24-dev-access-token-secret',
]);

function isMissing(value: unknown): boolean {
  return typeof value !== 'string' || value.trim().length === 0;
}

export function validateEnvironment(
  environment: Record<string, unknown>,
): Record<string, unknown> {
  const isProduction = environment.NODE_ENV === 'production';
  const selectedStripeMode =
    typeof environment.STRIPE_MODE === 'string'
      ? environment.STRIPE_MODE.trim()
      : '';
  const stripe = resolveStripeConfiguration(environment);
  if (
    environment.STRIPE_DIRECT_CHARGES_ENABLED !== undefined &&
    environment.STRIPE_DIRECT_CHARGES_ENABLED !== 'true' &&
    environment.STRIPE_DIRECT_CHARGES_ENABLED !== 'false'
  )
    throw new Error('STRIPE_DIRECT_CHARGES_ENABLED must be true or false.');
  if (isProduction && environment.STRIPE_DIRECT_CHARGES_ENABLED === 'true') {
    const secretName =
      stripe.mode === 'live'
        ? 'STRIPE_LIVE_CONNECT_WEBHOOK_SECRET'
        : 'STRIPE_TEST_CONNECT_WEBHOOK_SECRET';
    if (
      typeof environment[secretName] !== 'string' ||
      !String(environment[secretName]).trim().startsWith('whsec_')
    )
      throw new Error(
        `${secretName} must be configured before enabling direct driver payments.`,
      );
    if (isMissing(environment.REDIS_HOST))
      throw new Error(
        'REDIS_HOST must be configured for direct payment authorization and release workers.',
      );
  }
  const resolvedEnvironment = {
    ...environment,
    STRIPE_SECRET_KEY: stripe.secretKey,
    STRIPE_WEBHOOK_SECRET: stripe.webhookSecret,
  };
  const requiredKeys = isProduction
    ? [...REQUIRED_KEYS, ...REQUIRED_PRODUCTION_KEYS]
    : REQUIRED_KEYS;
  const missing = requiredKeys
    .filter((key) => isMissing(resolvedEnvironment[key]))
    .map((key) => {
      const mode = selectedStripeMode.toUpperCase();
      return mode &&
        (key === 'STRIPE_SECRET_KEY' || key === 'STRIPE_WEBHOOK_SECRET')
        ? key.replace('STRIPE_', `STRIPE_${mode}_`)
        : key;
    });

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}`,
    );
  }

  const playReviewPhoneNumber = environment.PLAY_REVIEW_PHONE_NUMBER;
  const playReviewPhoneNumbers = environment.PLAY_REVIEW_PHONE_NUMBERS;
  const playReviewOtpCode = environment.PLAY_REVIEW_OTP_CODE;
  const reviewPhoneNumbers = [playReviewPhoneNumber, playReviewPhoneNumbers]
    .filter((value): value is string => typeof value === 'string' && !isMissing(value))
    .flatMap((value) => value.split(',').map((phone) => phone.trim()))
    .filter(Boolean);
  const hasPlayReviewPhoneNumber = reviewPhoneNumbers.length > 0;
  const hasPlayReviewOtpCode = !isMissing(playReviewOtpCode);

  if (hasPlayReviewPhoneNumber !== hasPlayReviewOtpCode) {
    throw new Error(
      'PLAY_REVIEW_PHONE_NUMBER or PLAY_REVIEW_PHONE_NUMBERS and PLAY_REVIEW_OTP_CODE must be configured together.',
    );
  }
  if (
    hasPlayReviewPhoneNumber &&
    reviewPhoneNumbers.some((phone) => !/^\+[1-9]\d{7,14}$/.test(phone))
  ) {
    throw new Error('Play review phone numbers must use E.164 format.');
  }
  if (
    hasPlayReviewOtpCode &&
    !/^\d{6}$/.test(String(playReviewOtpCode).trim())
  ) {
    throw new Error('PLAY_REVIEW_OTP_CODE must contain exactly six digits.');
  }

  if (isProduction) {
    const accessTokenSecret = String(environment.ACCESS_TOKEN_SECRET);
    if (
      accessTokenSecret.length < 32 ||
      INSECURE_SECRET_VALUES.has(accessTokenSecret)
    ) {
      throw new Error(
        'ACCESS_TOKEN_SECRET must be a unique production secret of at least 32 characters.',
      );
    }

    const corsOrigins = String(environment.CORS_ORIGINS)
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
    if (
      corsOrigins.length === 0 ||
      corsOrigins.includes('*') ||
      corsOrigins.some((origin) => {
        try {
          return new URL(origin).origin !== origin;
        } catch {
          return true;
        }
      })
    ) {
      throw new Error(
        'CORS_ORIGINS must contain explicit, comma-separated URL origins in production.',
      );
    }

    if (!selectedStripeMode && stripe.mode !== 'live') {
      throw new Error(
        'STRIPE_SECRET_KEY must be a Stripe live-mode secret in production.',
      );
    }

    if (!stripe.webhookSecret.startsWith('whsec_')) {
      throw new Error(
        'STRIPE_WEBHOOK_SECRET must be a valid Stripe webhook signing secret in production.',
      );
    }

    try {
      const driverAppUrl = new URL(String(environment.DRIVER_APP_BASE_URL));
      if (driverAppUrl.protocol !== 'https:') {
        throw new Error('not HTTPS');
      }
    } catch {
      throw new Error(
        'DRIVER_APP_BASE_URL must be an HTTPS URL in production.',
      );
    }
  }

  return environment;
}
