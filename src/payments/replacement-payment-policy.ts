import { Prisma } from '@prisma/client';
import { directApplicationFee } from './customer-pricing';

/** Split the original driver's net earnings after the platform commission. */
export function replacementPaymentAmounts(driverEarnings: Prisma.Decimal) {
  if (!driverEarnings.isFinite() || driverEarnings.lte(0) || driverEarnings.decimalPlaces() > 2) {
    throw new Error('The driver earnings must be a positive monetary amount.');
  }
  const originalDriverAmount = driverEarnings.mul('0.30').toDecimalPlaces(2);
  return {
    originalDriverAmount,
    replacementDriverAmount: driverEarnings.sub(originalDriverAmount),
  };
}

/** A direct charge belongs to the first driver. Capture only their share and
 * the platform's original fees, releasing the unused card authorization. */
export function replacementCancellationAmounts(
  authorizedAmount: Prisma.Decimal,
  customerPlatformFeeAmount: Prisma.Decimal,
) {
  if (
    !authorizedAmount.isFinite() ||
    !customerPlatformFeeAmount.isFinite() ||
    authorizedAmount.lte(0) ||
    customerPlatformFeeAmount.lt(0) ||
    customerPlatformFeeAmount.gte(authorizedAmount) ||
    authorizedAmount.decimalPlaces() > 2 ||
    customerPlatformFeeAmount.decimalPlaces() > 2
  ) {
    throw new Error('Invalid original booking amounts.');
  }
  const platformFee = directApplicationFee(
    authorizedAmount,
    customerPlatformFeeAmount,
  );
  const driverEarnings = authorizedAmount.sub(platformFee);
  const split = replacementPaymentAmounts(driverEarnings);
  const firstCaptureAmount = platformFee.add(split.originalDriverAmount);
  return {
    ...split,
    platformFee,
    firstCaptureAmount,
    releasedAuthorizationAmount: authorizedAmount.sub(firstCaptureAmount),
  };
}
