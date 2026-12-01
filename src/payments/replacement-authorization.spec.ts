import { ConflictException, BadRequestException } from '@nestjs/common';
import { PaymentMethod, Prisma } from '@prisma/client';
import { PaymentsService } from './payments.service';
import { PAYMENT_POLICY_VERSION } from './payment-policy';

const amount = (value: string) => new Prisma.Decimal(value);

describe('replacement card authorization', () => {
  const previous = process.env.STRIPE_DIRECT_CHARGES_ENABLED;
  afterAll(() => {
    if (previous === undefined) delete process.env.STRIPE_DIRECT_CHARGES_ENABLED;
    else process.env.STRIPE_DIRECT_CHARGES_ENABLED = previous;
  });

  function setup(originalStatus = 'PENDING_REPLACEMENT') {
    process.env.STRIPE_DIRECT_CHARGES_ENABLED = 'true';
    const stage = jest.fn(async (tx, input) => ({
      ...input,
      id: 'replacement-hold',
      status: 'PAYMENT_HOLD_PENDING',
    }));
    const tx: any = {
      paymentHold: { findUnique: jest.fn(async () => null) },
      transportRequest: {
        findUnique: jest.fn(async ({ where }: any) =>
          where.id === 'replacement'
            ? { replacementForRequestId: 'original' }
            : {
                status: originalStatus,
                paymentHold: {
                  amount: amount('105.00'),
                  customerPlatformFeeAmount: amount('5.00'),
                },
              },
        ),
        findUniqueOrThrow: jest.fn(async () => ({
          status: originalStatus,
          paymentHold: {
            amount: amount('105.00'),
            customerPlatformFeeAmount: amount('5.00'),
          },
        })),
      },
    };
    const service = new PaymentsService(
      {} as never,
      {} as never,
      {} as never,
      undefined,
      { stage } as never,
    );
    jest.spyOn(service as any, 'toPaymentSummaryDto').mockReturnValue({ id: 'replacement-hold' });
    const authorize = (price: string, method = PaymentMethod.CREDIT_CARD) =>
      service.createHoldForAcceptedOffer(tx, {
        customerId: 'customer',
        requestId: 'replacement',
        acceptedOfferId: 'offer',
        driverId: 'new-driver',
        amount: amount(price),
        currency: 'CHF',
        paymentMethod: method,
        policyVersion: PAYMENT_POLICY_VERSION,
      });
    return { stage, authorize };
  }

  it('authorizes exactly 59.50 CHF without adding a second platform fee', async () => {
    const { stage, authorize } = setup();
    await authorize('59.50');
    expect(stage).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      amount: amount('59.50'),
      customerPlatformFeeAmount: amount('0'),
      driverId: 'new-driver',
    }));
  });

  it('rejects a changed offer price or wallet payment', async () => {
    const { stage, authorize } = setup();
    await expect(authorize('60.00')).rejects.toBeInstanceOf(ConflictException);
    await expect(authorize('59.50', PaymentMethod.APP_WALLET)).rejects.toBeInstanceOf(BadRequestException);
    expect(stage).not.toHaveBeenCalled();
  });

  it('rejects authorization after the original request stops awaiting replacement', async () => {
    const { stage, authorize } = setup('CANCELLED');
    await expect(authorize('59.50')).rejects.toBeInstanceOf(ConflictException);
    expect(stage).not.toHaveBeenCalled();
  });
});
