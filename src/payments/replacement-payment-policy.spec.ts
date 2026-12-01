import { Prisma } from '@prisma/client';
import { replacementCancellationAmounts, replacementPaymentAmounts } from './replacement-payment-policy';

describe('replacement payment allocation', () => {
  it.each(['100.00', '0.01', '17.33', '99.99'])(
    'allocates the full collected amount for %s',
    (value) => {
      const driverEarnings = new Prisma.Decimal(value);
      const split = replacementPaymentAmounts(driverEarnings);
      expect(split.originalDriverAmount.add(split.replacementDriverAmount).eq(driverEarnings)).toBe(true);
      expect(split.originalDriverAmount.decimalPlaces()).toBeLessThanOrEqual(2);
      expect(split.replacementDriverAmount.decimalPlaces()).toBeLessThanOrEqual(2);
    },
  );

  it('rejects invalid totals', () => {
    expect(() => replacementPaymentAmounts(new Prisma.Decimal(0))).toThrow();
    expect(() => replacementPaymentAmounts(new Prisma.Decimal('-1.00'))).toThrow();
    expect(() => replacementPaymentAmounts(new Prisma.Decimal('1.001'))).toThrow();
  });

  it('splits 85 CHF earnings into 25.50 CHF and 59.50 CHF', () => {
    const split = replacementPaymentAmounts(new Prisma.Decimal('85.00'));
    expect(split.originalDriverAmount.toFixed(2)).toBe('25.50');
    expect(split.replacementDriverAmount.toFixed(2)).toBe('59.50');
  });

  it('captures 45.50 CHF from the original 105 CHF authorization and releases 59.50 CHF', () => {
    const amounts = replacementCancellationAmounts(
      new Prisma.Decimal('105.00'),
      new Prisma.Decimal('5.00'),
    );
    expect(amounts.platformFee.toFixed(2)).toBe('20.00');
    expect(amounts.originalDriverAmount.toFixed(2)).toBe('25.50');
    expect(amounts.replacementDriverAmount.toFixed(2)).toBe('59.50');
    expect(amounts.firstCaptureAmount.toFixed(2)).toBe('45.50');
    expect(amounts.releasedAuthorizationAmount.toFixed(2)).toBe('59.50');
    expect(amounts.firstCaptureAmount.add(amounts.releasedAuthorizationAmount).toFixed(2)).toBe('105.00');
  });

  it('rejects invalid booking amounts', () => {
    expect(() => replacementCancellationAmounts(new Prisma.Decimal('105.00'), new Prisma.Decimal('105.00'))).toThrow();
    expect(() => replacementCancellationAmounts(new Prisma.Decimal('105.001'), new Prisma.Decimal('5.00'))).toThrow();
  });
});
