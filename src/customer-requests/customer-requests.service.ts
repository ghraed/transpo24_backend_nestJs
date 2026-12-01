import {
  confirmationSummary,
  paymentPolicy,
  heldCancellationRate,
  type ConfirmationFields,
} from '../payments/payment-policy';
import {
  customerOfferPrice,
  type CustomerPaymentPrice,
} from '../payments/customer-pricing';
import {
  cancellationFeeRate,
  customerCancellationAmounts,
  isFreeCancellationWindow,
  driverDetailsAvailable,
  driverTrackingAvailable,
} from '../payments/booking-policy';
import { FurnitureReservationsService } from './furniture-reservations.service';
import {
  reservationSummary,
  shouldDeferTransportPayment,
} from './furniture-reservation-policy';
import { assertScheduleWindow } from './schedule-window';
import {
  EditCustomerRequestDto,
  EDITABLE_REQUEST_FIELDS,
} from './dto/edit-customer-request.dto';
import {
  APPROVED_MATCHING_VEHICLE_WHERE,
  MATCHING_AVAILABILITY_SELECT,
  MatchingAvailability,
  coverageDistance,
  isEligibleRequest,
  requestIneligibilityReason,
  savedCoverageNotificationDistance,
} from '../driver/request-eligibility';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Optional,
  Logger,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { unlink } from 'node:fs/promises';
import { relative } from 'node:path';
type MulterFile = Express.Multer.File;
import {
  DriverDocumentType,
  DriverOfferStatus,
  DriverRequestAlertStatus,
  DriverStatus,
  GoodsHeavyShipmentType,
  GoodsShipmentSize,
  ItemCondition,
  ItemType,
  MotorcycleCondition,
  MotorcycleType,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  ServiceKey,
  TransportProofPhotoType,
  TransportRequestStatus,
  VehicleCondition,
  VehicleCargoType,
  VehicleType,
} from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { ChatService } from '../chat/chat.service';
import { PaymentsService } from '../payments/payments.service';
import { PaymentSummaryDto } from '../payments/dto/request-payment.dto';
import { TripsGateway } from '../trips/trips.gateway';
import {
  CustomerRequestResponseDto,
  CustomerHomeRequestSummaryDto,
  CustomerHomeResponseDto,
  CustomerRequestStatusResponseDto,
} from './dto/customer-request-response.dto';
import {
  AcceptedOfferResponseDto,
  CustomerAcceptOfferResponseDto,
} from './dto/customer-accept-offer-response.dto';
import {
  CustomerRequestOfferSummaryDto,
  CustomerRequestOffersResponseDto,
} from './dto/customer-request-offers.dto';
import {
  CustomerRequestTrackingResponseDto,
  RequestProofPhotoDto,
} from './dto/customer-request-tracking.dto';
import { NotificationsService } from '../notifications/notifications.service';

interface CreateCustomerRequestInput {
  clientDraftId?: string;
  customerId: string;
  serviceId: string;
  vehicleVin?: string;
  vehicleBrand?: string;
  vehicleModel?: string;
  vehicleSeries?: string;
  vehicleVariant?: string;
  vehicleManufactureYear?: number;
  vehicleEstimatedWeightKg?: number;
  vehicleBodyType?: string;
  vehicleDataSource?: string;
  vehicleCondition?: VehicleCondition;
  vehicleConditionNotes?: string;
  vehicleMobility?: string;
  vehicleIssues?: string[];
  vehicleTransmission?: string;
}

interface UpdatePickupLocationInput {
  customerId: string;
  requestId: string;
  latitude: number;
  longitude: number;
  address?: string;
  placeId?: string;
}

interface UpdateDropoffLocationInput {
  customerId: string;
  requestId: string;
  latitude: number;
  longitude: number;
  address?: string;
  placeId?: string;
}

interface UpdateScheduleAndItemDetailsInput {
  customerId: string;
  requestId: string;
  isImmediate: boolean;
  scheduledPickupAt?: Date;
  scheduledDeliveryAt?: Date;
  scheduleTimeZone?: string;
  itemTitle?: string;
  itemDescription?: string;
  itemType?: ItemType;
  itemBrand?: string;
  itemModel?: string;
  itemYear?: number;
  vehicleVin?: string;
  vehicleBrand?: string;
  vehicleModel?: string;
  vehicleSeries?: string;
  vehicleVariant?: string;
  vehicleManufactureYear?: number;
  vehicleEstimatedWeightKg?: number;
  vehicleBodyType?: string;
  vehicleDataSource?: string;
  vehicleCondition?: VehicleCondition;
  vehicleConditionNotes?: string;
  vehicleMobility?: string;
  vehicleIssues?: string[];
  vehicleTransmission?: string;
  itemCondition?: ItemCondition;
  itemWeightKg?: number;
  itemLengthCm?: number;
  itemWidthCm?: number;
  itemHeightCm?: number;
  requiresLoadingHelp: boolean;
  loadingWorkersCount?: number;
  specialInstructions?: string;
}

interface GetCustomerRequestTrackingInput {
  customerId: string;
  requestId: string;
}

interface MotorcycleRequestLocationInput {
  latitude: number;
  longitude: number;
  address?: string;
  placeId?: string;
}

interface CreateMotorcycleTransportRequestInput {
  customerId: string;
  motorcycleType: MotorcycleType;
  chassisNumber?: string;
  motorcycleCondition: MotorcycleCondition;
  requiresSpecialWrapping: boolean;
  requiresDedicatedCarrier: boolean;
  isImmediate?: boolean;
  scheduledPickupAt?: Date;
  scheduledDeliveryAt?: Date;
  scheduleTimeZone?: string;
  pickupLocation: MotorcycleRequestLocationInput;
  deliveryLocation: MotorcycleRequestLocationInput;
}

interface GoodsRequestLocationInput {
  latitude: number;
  longitude: number;
  address?: string;
  placeId?: string;
}

interface CreateGoodsTransportRequestInput {
  customerId: string;
  shipmentSize: GoodsShipmentSize;
  goodsDescription: string;
  approximateWeightKg: number;
  numberOfPieces: number;
  isFragile: boolean;
  requiresRefrigeration: boolean;
  heavyShipmentType?: GoodsHeavyShipmentType;
  isImmediate?: boolean;
  scheduledPickupAt?: Date;
  scheduledDeliveryAt?: Date;
  scheduleTimeZone?: string;
  pickupLocation: GoodsRequestLocationInput;
  deliveryLocation: GoodsRequestLocationInput;
}

interface FurnitureRequestLocationInput {
  latitude: number;
  longitude: number;
  address?: string;
  placeId?: string;
}

interface CreateFurnitureTransportRequestInput {
  customerId: string;
  furnitureDescription: string;
  approximateItemCount: number;
  needsHelpers?: boolean;
  helpersCount?: number;
  isImmediate?: boolean;
  scheduledPickupAt?: Date;
  scheduledDeliveryAt?: Date;
  scheduleTimeZone?: string;
  movingDate: Date;
  customerCanHelpLoading?: boolean;
  pickupLocation: FurnitureRequestLocationInput;
  deliveryLocation: FurnitureRequestLocationInput;
  files: MulterFile[];
}

interface UploadRequestPhotosInput {
  customerId: string;
  requestId: string;
  files: MulterFile[];
}

interface DeleteRequestPhotoInput {
  customerId: string;
  requestId: string;
  photoId: string;
}

interface SubmitCustomerRequestInput {
  customerId: string;
  requestId: string;
  customerNote?: string;
}

interface AcceptDriverOfferInput {
  customerId: string;
  requestId: string;
  offerId: string;
  confirm: boolean;
  paymentMethod?: PaymentMethod;
  supportsDeferredFurniture?: boolean;
  supportsDeferredVehicle?: boolean;
  stripePaymentMethodId?: string;
  policyVersion?: string;
}

interface FinalizeAcceptedOfferPaymentInput {
  customerId: string;
  requestId: string;
}

const RETRYABLE_PAYMENT_HOLD_STATUSES = new Set<PaymentStatus>([
  PaymentStatus.PAYMENT_FAILED,
  PaymentStatus.PAYMENT_RELEASED,
  PaymentStatus.PAYMENT_CANCELLED,
]);

const SUCCESSFUL_PAYMENT_HOLD_STATUSES = new Set<PaymentStatus>([
  PaymentStatus.PAYMENT_HELD,
  PaymentStatus.PAYMENT_CAPTURED,
]);

const ACTIVE_PAYMENT_HOLD_STATUSES = new Set<PaymentStatus>([
  PaymentStatus.PAYMENT_HOLD_PENDING,
  PaymentStatus.PAYMENT_HELD,
  PaymentStatus.PAYMENT_CAPTURE_PENDING,
  PaymentStatus.PAYMENT_CAPTURED,
]);

interface GetCustomerRequestStatusInput {
  customerId: string;
  requestId: string;
}

interface GetCustomerRequestOffersInput {
  customerId: string;
  requestId: string;
}

interface GetCustomerHomeInput {
  customerId: string;
}

interface ListCustomerRequestsInput {
  customerId: string;
}

interface DeleteCustomerRequestInput {
  customerId: string;
  requestId: string;
}

type RequestLocationResponse = {
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  placeId: string | null;
};

type ScheduleResponse = {
  isImmediate: boolean;
  scheduledPickupAt: string | null;
  scheduledDeliveryAt?: string | null;
};

type ItemDetailsResponse = {
  title: string | null;
  description: string | null;
  type: string | null;
  brand: string | null;
  model: string | null;
  year: number | null;
  condition: string | null;
  weightKg: number | null;
  dimensions: {
    lengthCm: number | null;
    widthCm: number | null;
    heightCm: number | null;
  };
  requiresLoadingHelp: boolean;
  loadingWorkersCount: number | null;
  specialInstructions: string | null;
};

type RequestPhotoResponse = {
  id: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  sortOrder: number;
  createdAt: string;
};

type TransportRequestResponseSource = {
  createdAt: Date;
  customer?: { name?: string | null } | null;
  assignedDriverId: string | null;
  acceptedOfferId: string | null;
  id: string;
  serviceId: string;
  status: TransportRequestStatus;
  pickupLatitude: number | null;
  pickupLongitude: number | null;
  pickupAddress: string | null;
  pickupPlaceId: string | null;
  dropoffLatitude: number | null;
  dropoffLongitude: number | null;
  dropoffAddress: string | null;
  dropoffPlaceId: string | null;
  scheduledPickupAt: Date | null;
  scheduledDeliveryAt?: Date | null;
  scheduleTimeZone?: string | null;
  deferredPaymentState?: string | null;
  confirmationOpensAt?: Date | null;
  paymentDeadlineAt?: Date | null;
  pickupConfirmedAt?: Date | null;
  reservationPaidAt?: Date | null;
  isImmediate: boolean;
  itemTitle: string | null;
  itemDescription: string | null;
  itemType: ItemType | null;
  itemBrand: string | null;
  itemModel: string | null;
  itemYear: number | null;
  vehicleVin: string | null;
  vehicleBrand: string | null;
  vehicleModel: string | null;
  vehicleSeries: string | null;
  vehicleVariant: string | null;
  vehicleManufactureYear: number | null;
  vehicleEstimatedWeightKg: number | null;
  vehicleBodyType: string | null;
  vehicleDataSource: string | null;
  vehicleCondition: VehicleCondition | null;
  vehicleConditionNotes: string | null;
  vehicleMobility?: string | null;
  vehicleIssues?: string[];
  vehicleTransmission?: string | null;
  motorcycleType: MotorcycleType | null;
  motorcycleChassisNumber: string | null;
  motorcycleCondition: MotorcycleCondition | null;
  requiresSpecialWrapping: boolean;
  requiresDedicatedCarrier: boolean;
  goodsShipmentSize: GoodsShipmentSize | null;
  goodsDescription: string | null;
  goodsApproximateWeightKg: number | null;
  goodsNumberOfPieces: number | null;
  goodsIsFragile: boolean;
  goodsRequiresRefrigeration: boolean;
  goodsHeavyShipmentType: GoodsHeavyShipmentType | null;
  furnitureDescription: string | null;
  furnitureApproximateItemCount: number | null;
  furnitureNeedsHelpers: boolean;
  furnitureCustomerCanHelpLoading: boolean;
  itemCondition: ItemCondition | null;
  itemWeightKg: number | null;
  itemLengthCm: number | null;
  itemWidthCm: number | null;
  itemHeightCm: number | null;
  requiresLoadingHelp: boolean;
  loadingWorkersCount: number | null;
  specialInstructions: string | null;
  customerNote: string | null;
  submittedAt: Date | null;
  photos: Array<{
    id: string;
    url: string;
    mimeType: string;
    sizeBytes: number;
    sortOrder: number;
    createdAt: Date;
  }>;
};

type TransportRequestStatusResponseSource = TransportRequestResponseSource & {
  assignedDriverId: string | null;
  itemPickedUpAt: Date | null;
  paymentStatus: PaymentStatus | null;
  createdAt: Date;
  updatedAt: Date;
  service: {
    id: string;
    key: ServiceKey;
    nameEn: string;
    nameAr: string;
    icon: string;
  };
  assignedDriver: {
    driverType?: string;
    firstName: string;
    lastName: string;
    vehicles: Array<{
      make: string;
      model: string;
      plateNumber: string;
      color: string | null;
    }>;
  } | null;
  driverLocations: Array<{
    latitude: number;
    longitude: number;
    recordedAt: Date;
  }>;
  paymentHold:
    | (ConfirmationFields & {
        capturedAt: Date | null;
        status: PaymentStatus;
        currency: string;
        amount: Prisma.Decimal;
        customerPlatformFeeAmount: Prisma.Decimal;
      })
    | null;
  paymentSettlement: {
    currency: string;
    collectedAmount: Prisma.Decimal;
    refundedAmount: Prisma.Decimal;
    retainedAmount: Prisma.Decimal;
    requiresManualReview: boolean;
  } | null;
};

type CustomerHomeRequestSource = {
  id: string;
  status: TransportRequestStatus;
  pickupAddress: string | null;
  dropoffAddress: string | null;
  scheduledPickupAt: Date | null;
  scheduledDeliveryAt?: Date | null;
  scheduleTimeZone?: string | null;
  submittedAt: Date | null;
  createdAt: Date;
  service: {
    key: ServiceKey;
    nameEn: string;
  };
};

type AcceptedOfferSource = {
  id: string;
  requestId: string;
  driverId: string;
  price: Prisma.Decimal;
  currency: string;
  estimatedPickupAt: Date | null;
  estimatedDeliveryAt: Date | null;
  estimatedDurationMinutes: number | null;
  message: string | null;
  status: DriverOfferStatus;
  acceptedAt: Date | null;
  createdAt: Date;
};

type CustomerRequestOfferSource = {
  id: string;
  requestId: string;
  driverId: string;
  price: Prisma.Decimal;
  currency: string;
  estimatedPickupAt: Date | null;
  estimatedDeliveryAt: Date | null;
  estimatedDurationMinutes: number | null;
  message: string | null;
  status: DriverOfferStatus;
  createdAt: Date;
  acceptedAt: Date | null;
  driver: {
    driverType?: string;
    firstName: string;
    lastName: string;
    averageRating: Prisma.Decimal | null;
    profilePhotoUrl: string | null;
    vehicles: Array<{
      documents: Array<{
        url: string;
      }>;
    }>;
  };
};

type DispatchSummary = CustomerRequestResponseDto['dispatchSummary'];

type DispatchResult = {
  summary: DispatchSummary;
  driverNotifications: Array<{
    userId: string;
    requestId: string;
    serviceType: string;
    distanceKm: number | null;
  }>;
};

type EligibleDriverDispatchCandidate = {
  id: string;
  userId: string;
  driverType?: string;
  firstName: string;
  lastName: string;
  status: DriverStatus;
  isProfileCompleted: boolean;
  availability: MatchingAvailability | null;
  vehicles: Array<{
    vehicleType: VehicleType;
    capacityKg: number | null;
    lengthCm: number | null;
    widthCm: number | null;
    heightCm: number | null;
    dimensionsAreStandard: boolean;
    allowedCargoTypes: VehicleCargoType[];
    workingSchedule: Prisma.JsonValue | null;
  }>;
};

type DriverRequestAlertSummaryPayload = {
  customerName: string;
  alertId: string;
  requestId: string;
  alertStatus: DriverRequestAlertStatus;
  requestStatus: TransportRequestStatus;
  service: {
    id: string;
    key: ServiceKey;
    nameEn: string;
    nameAr: string;
    icon: string | null;
  } | null;
  pickup: {
    latitude: number | null;
    longitude: number | null;
    address: string | null;
  };
  dropoff: {
    latitude: number | null;
    longitude: number | null;
    address: string | null;
  };
  schedule: {
    isImmediate: boolean;
    scheduledPickupAt: string | null;
    scheduledDeliveryAt?: string | null;
  };
  item: {
    title: string | null;
    type: ItemType | null;
    description: string | null;
  };
  vehicleDetails: {
    vin: string | null;
    brand: string | null;
    model: string | null;
    series: string | null;
    variant: string | null;
    manufactureYear: number | null;
    estimatedWeightKg: number | null;
    bodyType: string | null;
    condition: VehicleCondition | null;
    conditionNotes: string | null;
    mobility?: string | null;
    issues?: string[];
    transmission?: string | null;
  };
  distanceKm: number | null;
  requestCreatedAt: string;
  createdAt: string;
  submittedAt: string | null;
};

const MAX_TOTAL_PHOTOS = 8;
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const REQUEST_SELECT = {
  createdAt: true,
  customer: { select: { name: true } },
  assignedDriverId: true,
  acceptedOfferId: true,
  id: true,
  serviceId: true,
  status: true,
  submittedAt: true,
  pickupLatitude: true,
  pickupLongitude: true,
  pickupAddress: true,
  pickupPlaceId: true,
  dropoffLatitude: true,
  dropoffLongitude: true,
  dropoffAddress: true,
  dropoffPlaceId: true,
  scheduledPickupAt: true,
  scheduledDeliveryAt: true,
  scheduleTimeZone: true,
  deferredPaymentState: true,
  confirmationOpensAt: true,
  paymentDeadlineAt: true,
  pickupConfirmedAt: true,
  reservationPaidAt: true,
  isImmediate: true,
  itemTitle: true,
  itemDescription: true,
  itemType: true,
  itemBrand: true,
  itemModel: true,
  itemYear: true,
  vehicleVin: true,
  vehicleBrand: true,
  vehicleModel: true,
  vehicleSeries: true,
  vehicleVariant: true,
  vehicleManufactureYear: true,
  vehicleEstimatedWeightKg: true,
  vehicleBodyType: true,
  vehicleDataSource: true,
  vehicleCondition: true,
  vehicleConditionNotes: true,
  vehicleMobility: true,
  vehicleIssues: true,
  vehicleTransmission: true,
  motorcycleType: true,
  motorcycleChassisNumber: true,
  motorcycleCondition: true,
  requiresSpecialWrapping: true,
  requiresDedicatedCarrier: true,
  goodsShipmentSize: true,
  goodsDescription: true,
  goodsApproximateWeightKg: true,
  goodsNumberOfPieces: true,
  goodsIsFragile: true,
  goodsRequiresRefrigeration: true,
  goodsHeavyShipmentType: true,
  furnitureDescription: true,
  furnitureApproximateItemCount: true,
  furnitureNeedsHelpers: true,
  furnitureCustomerCanHelpLoading: true,
  itemCondition: true,
  itemWeightKg: true,
  itemLengthCm: true,
  itemWidthCm: true,
  itemHeightCm: true,
  requiresLoadingHelp: true,
  loadingWorkersCount: true,
  specialInstructions: true,
  customerNote: true,
  photos: {
    orderBy: { sortOrder: 'asc' as const },
    select: {
      id: true,
      url: true,
      mimeType: true,
      sizeBytes: true,
      sortOrder: true,
      createdAt: true,
    },
  },
} satisfies Prisma.TransportRequestSelect;

const REQUEST_STATUS_SELECT = {
  ...REQUEST_SELECT,
  customerId: true,
  assignedDriverId: true,
  itemPickedUpAt: true,
  paymentStatus: true,
  createdAt: true,
  updatedAt: true,
  service: {
    select: {
      id: true,
      key: true,
      nameEn: true,
      nameAr: true,
      icon: true,
    },
  },
  assignedDriver: {
    select: {
      driverType: true,
      firstName: true,
      lastName: true,
      vehicles: {
        where: { isActive: true },
        select: {
          make: true,
          model: true,
          plateNumber: true,
          color: true,
        },
        orderBy: { createdAt: 'asc' as const },
        take: 1,
      },
    },
  },
  driverLocations: {
    where: {
      requestId: { not: null },
    },
    orderBy: { recordedAt: 'desc' as const },
    select: {
      latitude: true,
      longitude: true,
      recordedAt: true,
    },
    take: 1,
  },
  paymentHold: {
    select: {
      capturedAt: true,
      authorizedAt: true,
      confirmationStartedAt: true,
      confirmationState: true,
      authorizationDueAt: true,
      approvalDeadlineAt: true,
      authorizationExpiresAt: true,
      policyVersion: true,
      failureReason: true,
      status: true,
      currency: true,
      amount: true,
      customerPlatformFeeAmount: true,
    },
  },
  paymentSettlement: {
    select: {
      currency: true,
      collectedAmount: true,
      refundedAmount: true,
      retainedAmount: true,
      requiresManualReview: true,
    },
  },
} satisfies Prisma.TransportRequestSelect;

const STATUS_LABELS: Record<TransportRequestStatus, string> = {
  RESERVED: 'Driver reserved — awaiting payment',
  DRAFT: 'Draft',
  PENDING_QUOTES: 'Waiting for driver offers',
  QUOTED: 'Offers received',
  ACCEPTED: 'Offer accepted',
  DRIVER_ASSIGNED: 'Driver assigned',
  DRIVER_GOING_TO_PICKUP: 'Driver going to pickup',
  DRIVER_ARRIVED_PICKUP: 'Driver arrived at pickup',
  ITEM_PICKED_UP: 'Item picked up',
  PICKUP_IN_PROGRESS: 'Driver heading to pickup',
  IN_TRANSIT: 'In transit',
  DRIVER_GOING_TO_DROPOFF: 'Driver going to dropoff',
  PENDING_REPLACEMENT: 'Waiting for replacement driver',
  DELIVERED: 'Delivered',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

const ACTIVE_REQUEST_STATUSES: TransportRequestStatus[] = [
  TransportRequestStatus.PENDING_QUOTES,
  TransportRequestStatus.QUOTED,
  TransportRequestStatus.ACCEPTED,
  TransportRequestStatus.DRIVER_ASSIGNED,
  TransportRequestStatus.DRIVER_GOING_TO_PICKUP,
  TransportRequestStatus.DRIVER_ARRIVED_PICKUP,
  TransportRequestStatus.ITEM_PICKED_UP,
  TransportRequestStatus.PICKUP_IN_PROGRESS,
  TransportRequestStatus.IN_TRANSIT,
  TransportRequestStatus.DRIVER_GOING_TO_DROPOFF,
];

const PRE_PICKUP_CANCELABLE_REQUEST_STATUSES = new Set<TransportRequestStatus>([
  TransportRequestStatus.ACCEPTED,
  TransportRequestStatus.DRIVER_ASSIGNED,
  TransportRequestStatus.DRIVER_GOING_TO_PICKUP,
  TransportRequestStatus.DRIVER_ARRIVED_PICKUP,
  TransportRequestStatus.PICKUP_IN_PROGRESS,
]);

const POST_PICKUP_REQUEST_STATUSES = new Set<TransportRequestStatus>([
  TransportRequestStatus.ITEM_PICKED_UP,
  TransportRequestStatus.IN_TRANSIT,
  TransportRequestStatus.DRIVER_GOING_TO_DROPOFF,
  TransportRequestStatus.DELIVERED,
  TransportRequestStatus.COMPLETED,
]);

const CANCELLABLE_COLLECTED_PAYMENT_STATUSES = new Set<PaymentStatus>([
  PaymentStatus.PAYMENT_CAPTURED,
]);

const DELETABLE_REQUEST_STATUSES: TransportRequestStatus[] = [
  TransportRequestStatus.DRAFT,
  TransportRequestStatus.PENDING_QUOTES,
  TransportRequestStatus.QUOTED,
  TransportRequestStatus.CANCELLED,
];

const ACCEPTABLE_OFFER_REQUEST_STATUSES: TransportRequestStatus[] = [
  TransportRequestStatus.PENDING_QUOTES,
  TransportRequestStatus.QUOTED,
];

@Injectable()
export class CustomerRequestsService {
  private readonly logger = new Logger(CustomerRequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly paymentsService: PaymentsService,
    private readonly chatService: ChatService,
    @Inject(forwardRef(() => TripsGateway))
    private readonly tripsGateway: TripsGateway,
    private readonly notificationsService: NotificationsService,
    @Optional()
    private readonly furnitureReservations?: FurnitureReservationsService,
  ) {}

  async createDraftRequest(
    input: CreateCustomerRequestInput,
  ): Promise<CustomerRequestResponseDto> {
    const service = await this.prisma.service.findUnique({
      where: { id: input.serviceId },
      select: { id: true, isActive: true, key: true },
    });

    if (!service || !service.isActive) {
      throw new BadRequestException('Service does not exist or is inactive.');
    }

    this.assertVehicleConditionForService({
      serviceKey: service.key,
      vehicleCondition: input.vehicleCondition,
    });

    const data: Prisma.TransportRequestUncheckedCreateInput = {
      clientDraftId: input.clientDraftId ?? null,
      customerId: input.customerId,
      serviceId: input.serviceId,
      status: TransportRequestStatus.DRAFT,
      vehicleVin: input.vehicleVin?.trim().toUpperCase() || null,
      vehicleBrand: input.vehicleBrand?.trim() || null,
      vehicleModel: input.vehicleModel?.trim() || null,
      vehicleSeries: input.vehicleSeries?.trim() || null,
      vehicleVariant: input.vehicleVariant?.trim() || null,
      vehicleManufactureYear: input.vehicleManufactureYear ?? null,
      vehicleEstimatedWeightKg: input.vehicleEstimatedWeightKg ?? null,
      vehicleBodyType: input.vehicleBodyType?.trim() || null,
      vehicleDataSource: input.vehicleDataSource?.trim() || null,
      vehicleMobility: input.vehicleMobility ?? null,
      vehicleIssues: input.vehicleIssues ?? [],
      vehicleTransmission: input.vehicleTransmission?.trim() || null,
      vehicleCondition:
        service.key === ServiceKey.VEHICLE_TRANSPORT
          ? (input.vehicleCondition ?? null)
          : null,
      vehicleConditionNotes:
        service.key === ServiceKey.VEHICLE_TRANSPORT
          ? input.vehicleConditionNotes?.trim() || null
          : null,
    };
    const request = input.clientDraftId
      ? await this.prisma.transportRequest.upsert({
          where: {
            customerId_clientDraftId: {
              customerId: input.customerId,
              clientDraftId: input.clientDraftId,
            },
          },
          create: data,
          update: {},
          select: REQUEST_SELECT,
        })
      : await this.prisma.transportRequest.create({
          data,
          select: REQUEST_SELECT,
        });
    if (request.serviceId !== input.serviceId)
      throw new BadRequestException('A draft cannot change service.');

    return this.toResponseDto(request);
  }

  async createMotorcycleTransportRequest(
    input: CreateMotorcycleTransportRequestInput,
  ): Promise<CustomerRequestResponseDto> {
    const service = await this.prisma.service.findUnique({
      where: { key: ServiceKey.MOTORCYCLE_TRANSPORT },
      select: { id: true, isActive: true },
    });

    if (!service || !service.isActive) {
      throw new BadRequestException(
        'Motorcycle transport service does not exist or is inactive.',
      );
    }

    const isSameAsPickup =
      input.pickupLocation.latitude === input.deliveryLocation.latitude &&
      input.pickupLocation.longitude === input.deliveryLocation.longitude;

    if (isSameAsPickup) {
      throw new BadRequestException(
        'Pickup and delivery locations cannot be exactly the same.',
      );
    }

    if (
      input.scheduledPickupAt &&
      Number.isNaN(input.scheduledPickupAt.getTime())
    ) {
      throw new BadRequestException(
        'scheduledPickupAt must be a valid ISO date.',
      );
    }

    if (input.isImmediate === false && !input.scheduledPickupAt) {
      throw new BadRequestException(
        'scheduledPickupAt is required when isImmediate is false.',
      );
    }

    if (
      input.scheduledPickupAt &&
      input.scheduledPickupAt.getTime() < Date.now()
    ) {
      throw new BadRequestException('scheduledPickupAt cannot be in the past.');
    }

    assertScheduleWindow({
      immediate: input.isImmediate ?? true,
      pickup: input.scheduledPickupAt,
      delivery: input.scheduledDeliveryAt,
      timeZone: input.scheduleTimeZone,
      furniture: false,
    });
    const request = await this.prisma.transportRequest.create({
      data: {
        customerId: input.customerId,
        serviceId: service.id,
        status: TransportRequestStatus.DRAFT,
        submittedAt: null,
        isImmediate: input.isImmediate ?? true,
        scheduleTimeZone: input.scheduleTimeZone ?? null,
        scheduledDeliveryAt: input.scheduledDeliveryAt ?? null,
        scheduledPickupAt:
          input.isImmediate === false
            ? (input.scheduledPickupAt ?? null)
            : null,
        pickupLatitude: input.pickupLocation.latitude,
        pickupLongitude: input.pickupLocation.longitude,
        pickupAddress: input.pickupLocation.address?.trim() || null,
        pickupPlaceId: input.pickupLocation.placeId?.trim() || null,
        dropoffLatitude: input.deliveryLocation.latitude,
        dropoffLongitude: input.deliveryLocation.longitude,
        dropoffAddress: input.deliveryLocation.address?.trim() || null,
        dropoffPlaceId: input.deliveryLocation.placeId?.trim() || null,
        itemTitle: this.toMotorcycleRequestTitle(input.motorcycleType),
        itemType: ItemType.MOTORCYCLE,
        motorcycleType: input.motorcycleType,
        motorcycleChassisNumber:
          input.chassisNumber?.trim().toUpperCase() || null,
        motorcycleCondition: input.motorcycleCondition,
        requiresSpecialWrapping: input.requiresSpecialWrapping,
        requiresDedicatedCarrier: input.requiresDedicatedCarrier,
      },
      select: REQUEST_SELECT,
    });

    return this.toResponseDto(request);
  }

  async createGoodsTransportRequest(
    input: CreateGoodsTransportRequestInput,
  ): Promise<CustomerRequestResponseDto> {
    const service = await this.prisma.service.findUnique({
      where: { key: ServiceKey.GOODS_TRANSPORT },
      select: { id: true, isActive: true },
    });

    if (!service || !service.isActive) {
      throw new BadRequestException(
        'Goods transport service does not exist or is inactive.',
      );
    }

    const isSameAsPickup =
      input.pickupLocation.latitude === input.deliveryLocation.latitude &&
      input.pickupLocation.longitude === input.deliveryLocation.longitude;

    if (isSameAsPickup) {
      throw new BadRequestException(
        'Pickup and delivery locations cannot be exactly the same.',
      );
    }

    if (input.approximateWeightKg <= 0) {
      throw new BadRequestException(
        'approximateWeightKg must be greater than 0.',
      );
    }

    if (!Number.isInteger(input.numberOfPieces) || input.numberOfPieces < 1) {
      throw new BadRequestException(
        'numberOfPieces must be an integer greater than or equal to 1.',
      );
    }

    if (input.approximateWeightKg >= 50 && !input.heavyShipmentType) {
      throw new BadRequestException(
        'heavyShipmentType is required when approximateWeightKg is 50 or more.',
      );
    }

    if (
      input.scheduledPickupAt &&
      Number.isNaN(input.scheduledPickupAt.getTime())
    ) {
      throw new BadRequestException(
        'scheduledPickupAt must be a valid ISO date.',
      );
    }

    if (input.isImmediate === false && !input.scheduledPickupAt) {
      throw new BadRequestException(
        'scheduledPickupAt is required when isImmediate is false.',
      );
    }

    if (
      input.scheduledPickupAt &&
      input.scheduledPickupAt.getTime() < Date.now()
    ) {
      throw new BadRequestException('scheduledPickupAt cannot be in the past.');
    }

    assertScheduleWindow({
      immediate: input.isImmediate ?? true,
      pickup: input.scheduledPickupAt,
      delivery: input.scheduledDeliveryAt,
      timeZone: input.scheduleTimeZone,
      furniture: false,
    });
    const request = await this.prisma.transportRequest.create({
      data: {
        customerId: input.customerId,
        serviceId: service.id,
        status: TransportRequestStatus.DRAFT,
        isImmediate: input.isImmediate ?? true,
        scheduleTimeZone: input.scheduleTimeZone ?? null,
        scheduledDeliveryAt: input.scheduledDeliveryAt ?? null,
        scheduledPickupAt:
          input.isImmediate === false
            ? (input.scheduledPickupAt ?? null)
            : null,
        pickupLatitude: input.pickupLocation.latitude,
        pickupLongitude: input.pickupLocation.longitude,
        pickupAddress: input.pickupLocation.address?.trim() || null,
        pickupPlaceId: input.pickupLocation.placeId?.trim() || null,
        dropoffLatitude: input.deliveryLocation.latitude,
        dropoffLongitude: input.deliveryLocation.longitude,
        dropoffAddress: input.deliveryLocation.address?.trim() || null,
        dropoffPlaceId: input.deliveryLocation.placeId?.trim() || null,
        itemTitle: `${input.shipmentSize} goods shipment`,
        itemDescription: input.goodsDescription.trim(),
        itemType: ItemType.GOODS,
        itemWeightKg: input.approximateWeightKg,
        itemCondition: input.isFragile ? ItemCondition.FRAGILE : null,
        goodsShipmentSize: input.shipmentSize,
        goodsDescription: input.goodsDescription.trim(),
        goodsApproximateWeightKg: input.approximateWeightKg,
        goodsNumberOfPieces: input.numberOfPieces,
        goodsIsFragile: input.isFragile,
        goodsRequiresRefrigeration: input.requiresRefrigeration,
        goodsHeavyShipmentType:
          input.approximateWeightKg >= 50
            ? (input.heavyShipmentType ?? null)
            : null,
      },
      select: REQUEST_SELECT,
    });

    return this.toResponseDto(request);
  }

  async createFurnitureTransportRequest(
    input: CreateFurnitureTransportRequestInput,
  ): Promise<CustomerRequestResponseDto> {
    if (!input.files || input.files.length === 0) {
      throw new BadRequestException(
        'At least one furniture photo is required.',
      );
    }

    const service = await this.prisma.service.findUnique({
      where: { key: ServiceKey.FURNITURE_TRANSPORT },
      select: { id: true, isActive: true },
    });

    if (!service || !service.isActive) {
      await this.cleanupFiles(input.files);
      throw new BadRequestException(
        'Furniture transport service does not exist or is inactive.',
      );
    }

    const isSameAsPickup =
      input.pickupLocation.latitude === input.deliveryLocation.latitude &&
      input.pickupLocation.longitude === input.deliveryLocation.longitude;

    if (isSameAsPickup) {
      await this.cleanupFiles(input.files);
      throw new BadRequestException(
        'Pickup and delivery locations cannot be exactly the same.',
      );
    }

    if (!input.furnitureDescription?.trim()) {
      await this.cleanupFiles(input.files);
      throw new BadRequestException('furnitureDescription is required.');
    }

    if (
      !Number.isInteger(input.approximateItemCount) ||
      input.approximateItemCount < 1
    ) {
      await this.cleanupFiles(input.files);
      throw new BadRequestException(
        'approximateItemCount must be an integer greater than or equal to 1.',
      );
    }

    if (Number.isNaN(input.movingDate.getTime())) {
      await this.cleanupFiles(input.files);
      throw new BadRequestException('movingDate must be a valid ISO date.');
    }

    if (
      input.scheduledPickupAt &&
      Number.isNaN(input.scheduledPickupAt.getTime())
    ) {
      await this.cleanupFiles(input.files);
      throw new BadRequestException(
        'scheduledPickupAt must be a valid ISO date.',
      );
    }

    if (input.isImmediate === false && !input.scheduledPickupAt) {
      await this.cleanupFiles(input.files);
      throw new BadRequestException(
        'scheduledPickupAt is required when isImmediate is false.',
      );
    }

    const effectiveMovingDate =
      input.isImmediate === false
        ? (input.scheduledPickupAt ?? input.movingDate)
        : input.movingDate;

    if (effectiveMovingDate.getTime() < Date.now()) {
      await this.cleanupFiles(input.files);
      throw new BadRequestException(
        input.isImmediate === false
          ? 'scheduledPickupAt cannot be in the past.'
          : 'movingDate cannot be in the past.',
      );
    }

    for (const file of input.files) {
      if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
        await this.cleanupFiles(input.files);
        throw new BadRequestException(
          'Only JPEG, PNG, and WEBP images are allowed.',
        );
      }
    }

    if (input.files.length > MAX_TOTAL_PHOTOS) {
      await this.cleanupFiles(input.files);
      throw new BadRequestException(
        `A request can have up to ${MAX_TOTAL_PHOTOS} photos.`,
      );
    }

    const photoRows = input.files.map((file, index) => {
      const storageKey = relative(process.cwd(), file.path).replace(/\\/g, '/');
      const url = `/${storageKey}`;
      return {
        url,
        storageKey,
        originalName: file.originalname || null,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        sortOrder: index + 1,
      };
    });

    try {
      assertScheduleWindow({
        immediate: input.isImmediate ?? false,
        pickup: effectiveMovingDate,
        delivery: input.scheduledDeliveryAt,
        timeZone: input.scheduleTimeZone,
        furniture: true,
      });
      const request = await this.prisma.transportRequest.create({
        data: {
          customerId: input.customerId,
          serviceId: service.id,
          status: TransportRequestStatus.DRAFT,
          submittedAt: null,
          isImmediate: input.isImmediate ?? false,
          scheduleTimeZone: input.scheduleTimeZone ?? null,
          scheduledDeliveryAt: input.scheduledDeliveryAt ?? null,
          scheduledPickupAt: effectiveMovingDate,
          pickupLatitude: input.pickupLocation.latitude,
          pickupLongitude: input.pickupLocation.longitude,
          pickupAddress: input.pickupLocation.address?.trim() || null,
          pickupPlaceId: input.pickupLocation.placeId?.trim() || null,
          dropoffLatitude: input.deliveryLocation.latitude,
          dropoffLongitude: input.deliveryLocation.longitude,
          dropoffAddress: input.deliveryLocation.address?.trim() || null,
          dropoffPlaceId: input.deliveryLocation.placeId?.trim() || null,
          itemTitle: 'Furniture transport',
          itemDescription: input.furnitureDescription.trim(),
          itemType: ItemType.FURNITURE,
          furnitureDescription: input.furnitureDescription.trim(),
          furnitureApproximateItemCount: input.approximateItemCount,
          furnitureNeedsHelpers: input.needsHelpers ?? false,
          furnitureCustomerCanHelpLoading:
            input.customerCanHelpLoading ?? false,
          requiresLoadingHelp: input.needsHelpers ?? false,
          loadingWorkersCount: input.needsHelpers
            ? (input.helpersCount ?? null)
            : null,
          photos: {
            create: photoRows,
          },
        },
        select: REQUEST_SELECT,
      });

      return this.toResponseDto(request);
    } catch (error) {
      await this.cleanupFiles(input.files);
      throw error;
    }
  }

  async updatePickupLocation(
    input: UpdatePickupLocationInput,
  ): Promise<CustomerRequestResponseDto> {
    if (!input.requestId.trim()) {
      throw new BadRequestException('requestId is required.');
    }

    const existingRequest = await this.prisma.transportRequest.findUnique({
      where: { id: input.requestId },
      select: {
        id: true,
        customerId: true,
        status: true,
      },
    });

    if (!existingRequest) {
      throw new NotFoundException('Transport request not found.');
    }

    if (existingRequest.customerId !== input.customerId) {
      throw new ForbiddenException(
        'You are not allowed to update this request.',
      );
    }

    if (existingRequest.status !== TransportRequestStatus.DRAFT) {
      throw new BadRequestException(
        'Pickup location can only be updated for draft requests.',
      );
    }

    const updatedRequest = await this.prisma.transportRequest.update({
      where: { id: input.requestId },
      data: {
        pickupLatitude: input.latitude,
        pickupLongitude: input.longitude,
        pickupAddress: input.address ?? null,
        pickupPlaceId: input.placeId ?? null,
      },
      select: REQUEST_SELECT,
    });

    return this.toResponseDto(updatedRequest);
  }

  async updateDropoffLocation(
    input: UpdateDropoffLocationInput,
  ): Promise<CustomerRequestResponseDto> {
    if (!input.requestId.trim()) {
      throw new BadRequestException('requestId is required.');
    }

    const existingRequest = await this.prisma.transportRequest.findUnique({
      where: { id: input.requestId },
      select: {
        id: true,
        customerId: true,
        status: true,
        pickupLatitude: true,
        pickupLongitude: true,
      },
    });

    if (!existingRequest) {
      throw new NotFoundException('Transport request not found.');
    }

    if (existingRequest.customerId !== input.customerId) {
      throw new ForbiddenException(
        'You are not allowed to update this request.',
      );
    }

    if (existingRequest.status !== TransportRequestStatus.DRAFT) {
      throw new BadRequestException(
        'Dropoff location can only be updated for draft requests.',
      );
    }

    if (
      existingRequest.pickupLatitude === null ||
      existingRequest.pickupLongitude === null
    ) {
      throw new BadRequestException(
        'Pickup location must be selected before dropoff location.',
      );
    }

    const isSameAsPickup =
      existingRequest.pickupLatitude === input.latitude &&
      existingRequest.pickupLongitude === input.longitude;

    if (isSameAsPickup) {
      throw new BadRequestException(
        'Pickup and dropoff locations cannot be exactly the same.',
      );
    }

    const updatedRequest = await this.prisma.transportRequest.update({
      where: { id: input.requestId },
      data: {
        dropoffLatitude: input.latitude,
        dropoffLongitude: input.longitude,
        dropoffAddress: input.address ?? null,
        dropoffPlaceId: input.placeId ?? null,
      },
      select: REQUEST_SELECT,
    });

    return this.toResponseDto(updatedRequest);
  }

  async updateScheduleAndItemDetails(
    input: UpdateScheduleAndItemDetailsInput,
  ): Promise<CustomerRequestResponseDto> {
    if (!input.requestId.trim()) {
      throw new BadRequestException('requestId is required.');
    }

    const existingRequest = await this.prisma.transportRequest.findUnique({
      where: { id: input.requestId },
      select: {
        id: true,
        customerId: true,
        status: true,
        pickupLatitude: true,
        pickupLongitude: true,
        dropoffLatitude: true,
        dropoffLongitude: true,
        service: {
          select: {
            key: true,
          },
        },
      },
    });

    if (!existingRequest) {
      throw new NotFoundException('Transport request not found.');
    }

    if (existingRequest.customerId !== input.customerId) {
      throw new ForbiddenException(
        'You are not allowed to update this request.',
      );
    }

    if (existingRequest.status !== TransportRequestStatus.DRAFT) {
      throw new BadRequestException(
        'Schedule and item details can only be updated for draft requests.',
      );
    }

    if (
      existingRequest.pickupLatitude === null ||
      existingRequest.pickupLongitude === null
    ) {
      throw new BadRequestException(
        'Pickup location must be selected before schedule and item details.',
      );
    }

    if (
      existingRequest.dropoffLatitude === null ||
      existingRequest.dropoffLongitude === null
    ) {
      throw new BadRequestException(
        'Dropoff location must be selected before schedule and item details.',
      );
    }

    if (!input.isImmediate && !input.scheduledPickupAt) {
      throw new BadRequestException(
        'scheduledPickupAt is required when isImmediate is false.',
      );
    }

    if (
      input.scheduledPickupAt &&
      Number.isNaN(input.scheduledPickupAt.getTime())
    ) {
      throw new BadRequestException(
        'scheduledPickupAt must be a valid ISO date.',
      );
    }

    if (
      input.scheduledPickupAt &&
      input.scheduledPickupAt.getTime() < Date.now()
    ) {
      throw new BadRequestException('scheduledPickupAt cannot be in the past.');
    }

    assertScheduleWindow({
      immediate: input.isImmediate,
      pickup: input.scheduledPickupAt,
      delivery: input.scheduledDeliveryAt,
      timeZone: input.scheduleTimeZone,
      furniture: existingRequest.service.key === ServiceKey.FURNITURE_TRANSPORT,
    });

    const isVehicle =
      existingRequest.service.key === ServiceKey.VEHICLE_TRANSPORT;
    if (isVehicle && input.itemType && input.itemType !== ItemType.VEHICLE) {
      throw new BadRequestException(
        'Vehicle requests cannot change item type.',
      );
    }
    if (!isVehicle && (!input.itemTitle?.trim() || !input.itemType)) {
      throw new BadRequestException('Item title and type are required.');
    }
    if (
      !isVehicle &&
      (input.vehicleMobility ||
        input.vehicleIssues?.length ||
        input.vehicleTransmission)
    ) {
      throw new BadRequestException(
        'Vehicle details are not valid for this service.',
      );
    }
    const vehicleTitle =
      [input.vehicleBrand, input.vehicleModel]
        .filter(Boolean)
        .join(' ')
        .trim() || 'Vehicle transport';
    if (
      isVehicle &&
      (!input.vehicleBrand?.trim() ||
        !input.vehicleModel?.trim() ||
        !input.vehicleManufactureYear ||
        !input.vehicleEstimatedWeightKg)
    ) {
      throw new BadRequestException('Vehicle data is incomplete.');
    }

    const currentYear = new Date().getFullYear();
    if (
      input.itemYear !== undefined &&
      (input.itemYear < 1900 || input.itemYear > currentYear + 1)
    ) {
      throw new BadRequestException(
        `itemYear must be between 1900 and ${currentYear + 1}.`,
      );
    }

    if (
      input.vehicleManufactureYear !== undefined &&
      (input.vehicleManufactureYear < 1900 ||
        input.vehicleManufactureYear > currentYear + 1)
    ) {
      throw new BadRequestException(
        `vehicleManufactureYear must be between 1900 and ${currentYear + 1}.`,
      );
    }

    if (
      input.vehicleEstimatedWeightKg !== undefined &&
      input.vehicleEstimatedWeightKg <= 0
    ) {
      throw new BadRequestException(
        'vehicleEstimatedWeightKg must be greater than 0.',
      );
    }

    if (
      !isVehicle &&
      input.requiresLoadingHelp &&
      (!input.loadingWorkersCount || input.loadingWorkersCount <= 0)
    ) {
      throw new BadRequestException(
        'loadingWorkersCount must be greater than 0 when requiresLoadingHelp is true.',
      );
    }

    const normalizedLoadingWorkersCount = input.requiresLoadingHelp
      ? (input.loadingWorkersCount ?? null)
      : null;

    this.assertVehicleConditionForService({
      serviceKey: existingRequest.service.key,
      vehicleCondition: input.vehicleCondition,
    });

    const updatedRequest = await this.prisma.transportRequest.update({
      where: { id: input.requestId },
      data: {
        isImmediate: input.isImmediate,
        scheduleTimeZone: input.scheduleTimeZone,
        scheduledDeliveryAt: input.scheduledDeliveryAt,
        scheduledPickupAt: input.isImmediate
          ? null
          : (input.scheduledPickupAt ?? null),
        itemTitle: isVehicle ? vehicleTitle : input.itemTitle!.trim(),
        itemDescription: input.itemDescription?.trim() || null,
        itemType: isVehicle ? ItemType.VEHICLE : input.itemType,
        itemBrand: isVehicle
          ? input.vehicleBrand?.trim() || null
          : input.itemBrand?.trim() || null,
        itemModel: isVehicle
          ? input.vehicleModel?.trim() || null
          : input.itemModel?.trim() || null,
        itemYear: isVehicle
          ? (input.vehicleManufactureYear ?? null)
          : (input.itemYear ?? null),
        vehicleVin: input.vehicleVin?.trim().toUpperCase() || null,
        vehicleBrand: input.vehicleBrand?.trim() || null,
        vehicleModel: input.vehicleModel?.trim() || null,
        vehicleSeries: input.vehicleSeries?.trim() || null,
        vehicleVariant: input.vehicleVariant?.trim() || null,
        vehicleManufactureYear: input.vehicleManufactureYear ?? null,
        vehicleEstimatedWeightKg: input.vehicleEstimatedWeightKg ?? null,
        vehicleBodyType: input.vehicleBodyType?.trim() || null,
        vehicleDataSource: input.vehicleDataSource?.trim() || null,
        vehicleMobility: input.vehicleMobility ?? null,
        vehicleIssues: input.vehicleIssues ?? [],
        vehicleTransmission: input.vehicleTransmission?.trim() || null,
        vehicleCondition:
          existingRequest.service.key === ServiceKey.VEHICLE_TRANSPORT
            ? (input.vehicleCondition ?? null)
            : null,
        vehicleConditionNotes:
          existingRequest.service.key === ServiceKey.VEHICLE_TRANSPORT
            ? input.vehicleConditionNotes?.trim() || null
            : null,
        itemCondition: input.itemCondition ?? null,
        itemWeightKg: isVehicle
          ? (input.vehicleEstimatedWeightKg ?? null)
          : (input.itemWeightKg ?? null),
        itemLengthCm: isVehicle ? null : (input.itemLengthCm ?? null),
        itemWidthCm: isVehicle ? null : (input.itemWidthCm ?? null),
        itemHeightCm: isVehicle ? null : (input.itemHeightCm ?? null),
        requiresLoadingHelp: isVehicle ? false : input.requiresLoadingHelp,
        loadingWorkersCount: isVehicle ? null : normalizedLoadingWorkersCount,
        specialInstructions: input.specialInstructions?.trim() || null,
      },
      select: REQUEST_SELECT,
    });

    return this.toResponseDto(updatedRequest);
  }

  async uploadRequestPhotos(
    input: UploadRequestPhotosInput,
  ): Promise<{ requestId: string; photos: RequestPhotoResponse[] }> {
    if (!input.requestId.trim()) {
      throw new BadRequestException('requestId is required.');
    }

    if (!input.files || input.files.length === 0) {
      throw new BadRequestException('At least one image file is required.');
    }

    const existingRequest = await this.prisma.transportRequest.findUnique({
      where: { id: input.requestId },
      select: {
        id: true,
        customerId: true,
        status: true,
        pickupLatitude: true,
        pickupLongitude: true,
        dropoffLatitude: true,
        dropoffLongitude: true,
        _count: {
          select: { photos: true },
        },
      },
    });

    if (!existingRequest) {
      await this.cleanupFiles(input.files);
      throw new NotFoundException('Transport request not found.');
    }

    if (existingRequest.customerId !== input.customerId) {
      await this.cleanupFiles(input.files);
      throw new ForbiddenException(
        'You are not allowed to update this request.',
      );
    }

    if (existingRequest.status !== TransportRequestStatus.DRAFT) {
      await this.cleanupFiles(input.files);
      throw new BadRequestException(
        'Photos can only be updated for draft requests.',
      );
    }

    if (
      existingRequest.pickupLatitude === null ||
      existingRequest.pickupLongitude === null
    ) {
      await this.cleanupFiles(input.files);
      throw new BadRequestException(
        'Pickup location must be selected before uploading photos.',
      );
    }

    if (
      existingRequest.dropoffLatitude === null ||
      existingRequest.dropoffLongitude === null
    ) {
      await this.cleanupFiles(input.files);
      throw new BadRequestException(
        'Dropoff location must be selected before uploading photos.',
      );
    }

    for (const file of input.files) {
      if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
        await this.cleanupFiles(input.files);
        throw new BadRequestException(
          'Only JPEG, PNG, and WEBP images are allowed.',
        );
      }
    }

    const nextTotal = existingRequest._count.photos + input.files.length;
    if (nextTotal > MAX_TOTAL_PHOTOS) {
      await this.cleanupFiles(input.files);
      throw new BadRequestException(
        `A request can have up to ${MAX_TOTAL_PHOTOS} photos.`,
      );
    }

    const startOrder = existingRequest._count.photos;
    const photoRows = input.files.map((file, index) => {
      const storageKey = relative(process.cwd(), file.path).replace(/\\/g, '/');
      const url = `/${storageKey}`;
      return {
        requestId: input.requestId,
        url,
        storageKey,
        originalName: file.originalname || null,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        sortOrder: startOrder + index + 1,
      };
    });

    try {
      await this.prisma.transportRequestPhoto.createMany({
        data: photoRows,
      });
    } catch (error) {
      await this.cleanupFiles(input.files);
      throw error;
    }

    const photos = await this.prisma.transportRequestPhoto.findMany({
      where: { requestId: input.requestId },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        url: true,
        mimeType: true,
        sizeBytes: true,
        sortOrder: true,
        createdAt: true,
      },
    });

    return {
      requestId: input.requestId,
      photos: this.toPhotoResponses(photos),
    };
  }

  async deleteRequestPhoto(
    input: DeleteRequestPhotoInput,
  ): Promise<{ requestId: string; photos: RequestPhotoResponse[] }> {
    if (!input.requestId.trim() || !input.photoId.trim()) {
      throw new BadRequestException('requestId and photoId are required.');
    }

    const existingRequest = await this.prisma.transportRequest.findUnique({
      where: { id: input.requestId },
      select: {
        id: true,
        customerId: true,
        status: true,
      },
    });

    if (!existingRequest) {
      throw new NotFoundException('Transport request not found.');
    }

    if (existingRequest.customerId !== input.customerId) {
      throw new ForbiddenException(
        'You are not allowed to update this request.',
      );
    }

    if (existingRequest.status !== TransportRequestStatus.DRAFT) {
      throw new BadRequestException(
        'Photos can only be updated for draft requests.',
      );
    }

    const photo = await this.prisma.transportRequestPhoto.findFirst({
      where: {
        id: input.photoId,
        requestId: input.requestId,
      },
      select: {
        id: true,
        storageKey: true,
      },
    });

    if (!photo) {
      throw new NotFoundException('Photo not found.');
    }

    await this.prisma.transportRequestPhoto.delete({
      where: { id: photo.id },
    });

    if (photo.storageKey) {
      const absolutePath = `${process.cwd()}/${photo.storageKey}`;
      await unlink(absolutePath).catch(() => undefined);
    }

    const photos = await this.prisma.transportRequestPhoto.findMany({
      where: { requestId: input.requestId },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        url: true,
        mimeType: true,
        sizeBytes: true,
        sortOrder: true,
        createdAt: true,
      },
    });

    return {
      requestId: input.requestId,
      photos: this.toPhotoResponses(photos),
    };
  }

  private async validateSubmittedRequest(
    request: TransportRequestResponseSource,
  ): Promise<void> {
    if (request.pickupLatitude === null || request.pickupLongitude === null) {
      throw new BadRequestException(
        'Pickup location is required before submission.',
      );
    }

    if (request.dropoffLatitude === null || request.dropoffLongitude === null) {
      throw new BadRequestException(
        'Dropoff location is required before submission.',
      );
    }

    if (!request.isImmediate && request.scheduledPickupAt === null) {
      throw new BadRequestException(
        'Scheduled pickup time is required when request is not immediate.',
      );
    }

    if (
      !request.isImmediate &&
      request.scheduledPickupAt !== null &&
      request.scheduledPickupAt.getTime() < Date.now()
    ) {
      throw new BadRequestException(
        'Scheduled pickup time must be in the future.',
      );
    }

    if (!request.itemTitle?.trim()) {
      throw new BadRequestException(
        'Item title is required before submission.',
      );
    }

    if (request.itemType === null) {
      throw new BadRequestException('Item type is required before submission.');
    }

    const service = await this.prisma.service.findUnique({
      where: { id: request.serviceId },
      select: { id: true, key: true },
    });
    if (!service) {
      throw new BadRequestException('Service is invalid for this request.');
    }

    assertScheduleWindow({
      requireDates: true,
      // Bicycle requests share the motorcycle service and use the OTHER item type.
      bicycle:
        service.key === ServiceKey.MOTORCYCLE_TRANSPORT &&
        request.itemType === ItemType.OTHER,
      immediate: request.isImmediate,
      pickup: request.scheduledPickupAt ?? undefined,
      delivery: request.scheduledDeliveryAt ?? undefined,
      timeZone: request.scheduleTimeZone ?? undefined,
      furniture: service.key === ServiceKey.FURNITURE_TRANSPORT,
    });

    if (service.key === ServiceKey.VEHICLE_TRANSPORT) {
      if (!request.vehicleBrand?.trim()) {
        throw new BadRequestException(
          'vehicleBrand is required for vehicle transport.',
        );
      }
      if (!request.vehicleModel?.trim()) {
        throw new BadRequestException(
          'vehicleModel is required for vehicle transport.',
        );
      }
      if (!request.vehicleManufactureYear) {
        throw new BadRequestException(
          'vehicleManufactureYear is required for vehicle transport.',
        );
      }
      if (
        !request.vehicleEstimatedWeightKg ||
        request.vehicleEstimatedWeightKg <= 0
      ) {
        throw new BadRequestException(
          'vehicleEstimatedWeightKg must be greater than 0 for vehicle transport.',
        );
      }
    }

    if (service.key === ServiceKey.MOTORCYCLE_TRANSPORT) {
      if (!request.motorcycleType) {
        throw new BadRequestException(
          'motorcycleType is required for motorcycle transport.',
        );
      }
      if (!request.motorcycleCondition) {
        throw new BadRequestException(
          'motorcycleCondition is required for motorcycle transport.',
        );
      }
    }

    if (service.key === ServiceKey.GOODS_TRANSPORT) {
      if (!request.goodsShipmentSize) {
        throw new BadRequestException(
          'shipmentSize is required for goods transport.',
        );
      }
      if (!request.goodsDescription?.trim()) {
        throw new BadRequestException(
          'goodsDescription is required for goods transport.',
        );
      }
      if (
        !request.goodsApproximateWeightKg ||
        request.goodsApproximateWeightKg <= 0
      ) {
        throw new BadRequestException(
          'approximateWeightKg must be greater than 0 for goods transport.',
        );
      }
      if (
        !request.goodsNumberOfPieces ||
        !Number.isInteger(request.goodsNumberOfPieces) ||
        request.goodsNumberOfPieces < 1
      ) {
        throw new BadRequestException(
          'numberOfPieces must be an integer greater than or equal to 1 for goods transport.',
        );
      }
      if (
        request.goodsApproximateWeightKg >= 50 &&
        !request.goodsHeavyShipmentType
      ) {
        throw new BadRequestException(
          'heavyShipmentType is required when approximateWeightKg is 50 or more.',
        );
      }
    }

    if (service.key === ServiceKey.FURNITURE_TRANSPORT) {
      if (request.photos.length === 0) {
        throw new BadRequestException(
          'At least one furniture photo is required for furniture transport.',
        );
      }
      if (!request.furnitureDescription?.trim()) {
        throw new BadRequestException(
          'furnitureDescription is required for furniture transport.',
        );
      }
      if (
        !request.furnitureApproximateItemCount ||
        !Number.isInteger(request.furnitureApproximateItemCount) ||
        request.furnitureApproximateItemCount < 1
      ) {
        throw new BadRequestException(
          'approximateItemCount must be an integer greater than or equal to 1 for furniture transport.',
        );
      }
      if (!request.isImmediate) {
        if (!request.scheduledPickupAt) {
          throw new BadRequestException(
            'movingDate is required for furniture transport.',
          );
        }
        if (request.scheduledPickupAt.getTime() < Date.now()) {
          throw new BadRequestException(
            'movingDate cannot be in the past for furniture transport.',
          );
        }
      }
    }
  }

  private async canEditRequest(
    requestId: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<boolean> {
    return (
      (await db.transportRequest.count({
        where: {
          id: requestId,
          status: TransportRequestStatus.PENDING_QUOTES,
          assignedDriverId: null,
          acceptedOfferId: null,
          acceptedAt: null,
          offers: { none: {} },
        },
      })) > 0
    );
  }

  async getRequestForEdit(customerId: string, requestId: string) {
    const request = await this.prisma.transportRequest.findUnique({
      where: { id: requestId, deletedByCustomerAt: null },
      include: { photos: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!request) throw new NotFoundException('Transport request not found.');
    if (request.customerId !== customerId)
      throw new ForbiddenException('You are not allowed to edit this request.');
    if (!(await this.canEditRequest(requestId)))
      throw new ConflictException({
        code: 'REQUEST_EDIT_LOCKED',
        message:
          'This request can no longer be edited because a driver sent an offer or it is no longer waiting for offers.',
      });
    return {
      ...Object.fromEntries(
        EDITABLE_REQUEST_FIELDS.map((key) => [key, request[key]]),
      ),
      updatedAt: request.updatedAt.toISOString(),
      pickupLocation: {
        latitude: request.pickupLatitude,
        longitude: request.pickupLongitude,
        address: request.pickupAddress,
        placeId: request.pickupPlaceId,
      },
      dropoffLocation: {
        latitude: request.dropoffLatitude,
        longitude: request.dropoffLongitude,
        address: request.dropoffAddress,
        placeId: request.dropoffPlaceId,
      },
      retainedPhotoIds: request.photos.map((photo) => photo.id),
      photos: this.toPhotoResponses(request.photos),
    };
  }

  async editCustomerRequest(
    customerId: string,
    requestId: string,
    dto: EditCustomerRequestDto,
    files: MulterFile[],
  ) {
    const pendingEvents: (() => void)[] = [];
    const removedStorageKeys: string[] = [];
    let dispatch!: DispatchResult;
    let updatedRequest: TransportRequestResponseSource & {
      service: {
        id: string;
        key: ServiceKey;
        nameEn: string;
        nameAr: string;
        icon: string | null;
      } | null;
    };
    try {
      updatedRequest = await this.prisma.$transaction(
        async (tx) => {
          // Offer creation takes the same lock, so an edit cannot pass after an offer is sent.
          await tx.$queryRaw`SELECT id FROM transport_requests WHERE id = ${requestId} FOR UPDATE`;
          const request = await tx.transportRequest.findUnique({
            where: { id: requestId },
            select: { ...REQUEST_SELECT, customerId: true, updatedAt: true },
          });
          if (!request)
            throw new NotFoundException('Transport request not found.');
          if (request.customerId !== customerId)
            throw new ForbiddenException(
              'You are not allowed to edit this request.',
            );
          if (dto.serviceId !== request.serviceId) {
            throw new BadRequestException(
              'The service type cannot be changed. Delete this request and create a new one.',
            );
          }
          if (!(await this.canEditRequest(requestId, tx)))
            throw new ConflictException({
              code: 'REQUEST_EDIT_LOCKED',
              message:
                'This request can no longer be edited because a driver sent an offer or it is no longer waiting for offers.',
            });
          if (request.updatedAt.toISOString() !== dto.updatedAt)
            throw new ConflictException(
              'This request changed. Reopen it before editing again.',
            );
          if (
            dto.retainedPhotoIds.some(
              (id) => !request.photos.some((photo) => photo.id === id),
            )
          )
            throw new BadRequestException('Invalid retained photo.');
          if (dto.retainedPhotoIds.length + files.length > MAX_TOTAL_PHOTOS)
            throw new BadRequestException('A request can have up to 8 photos.');
          const service = await tx.service.findUnique({
            where: { id: request.serviceId },
          });
          if (!service?.isActive)
            throw new BadRequestException('Service is unavailable.');
          assertScheduleWindow({
            immediate: dto.isImmediate,
            pickup: dto.scheduledPickupAt
              ? new Date(dto.scheduledPickupAt)
              : undefined,
            timeZone:
              dto.scheduleTimeZone ?? request.scheduleTimeZone ?? undefined,
            delivery: dto.scheduledDeliveryAt
              ? new Date(dto.scheduledDeliveryAt)
              : (request.scheduledDeliveryAt ?? undefined),
            furniture: service.key === ServiceKey.FURNITURE_TRANSPORT,
          });
          const data: Prisma.TransportRequestUncheckedUpdateInput = {
            ...Object.fromEntries(
              EDITABLE_REQUEST_FIELDS.filter(
                (key) => key !== 'serviceId' && dto[key] !== undefined,
              ).map((key) => [key, dto[key]]),
            ),
            pickupLatitude: dto.pickupLocation.latitude,
            pickupLongitude: dto.pickupLocation.longitude,
            pickupAddress: dto.pickupLocation.address ?? null,
            pickupPlaceId: dto.pickupLocation.placeId ?? null,
            dropoffLatitude: dto.dropoffLocation.latitude,
            dropoffLongitude: dto.dropoffLocation.longitude,
            dropoffAddress: dto.dropoffLocation.address ?? null,
            dropoffPlaceId: dto.dropoffLocation.placeId ?? null,
            scheduledPickupAt: dto.isImmediate
              ? null
              : dto.scheduledPickupAt
                ? new Date(dto.scheduledPickupAt)
                : null,
          };
          // Keep matching and driver summaries consistent with the service-specific inputs.
          if (service.key === ServiceKey.VEHICLE_TRANSPORT) {
            data.itemType = ItemType.VEHICLE;
            data.itemBrand = dto.vehicleBrand;
            data.itemModel = dto.vehicleModel;
            data.itemYear = dto.vehicleManufactureYear;
            data.itemWeightKg = dto.vehicleEstimatedWeightKg;
            if (dto.vehicleMobility) {
              data.vehicleCondition =
                dto.vehicleMobility === 'RUNNING'
                  ? VehicleCondition.RUNNING
                  : dto.vehicleMobility === 'ROLLABLE'
                    ? VehicleCondition.NEEDS_WINCH
                    : VehicleCondition.NEEDS_CRANE;
            }
          } else if (service.key === ServiceKey.GOODS_TRANSPORT) {
            data.itemType = ItemType.GOODS;
            data.itemDescription = dto.goodsDescription;
            data.itemWeightKg = dto.goodsApproximateWeightKg;
            data.itemCondition = dto.goodsIsFragile
              ? ItemCondition.FRAGILE
              : null;
            if ((dto.goodsApproximateWeightKg ?? 0) < 50)
              data.goodsHeavyShipmentType = null;
          } else if (service.key === ServiceKey.FURNITURE_TRANSPORT) {
            data.itemType = ItemType.FURNITURE;
            data.itemDescription = dto.furnitureDescription;
            data.requiresLoadingHelp = dto.furnitureNeedsHelpers;
          } else if (service.key === ServiceKey.MOTORCYCLE_TRANSPORT) {
            data.itemType = request.itemType;
            if (dto.specialInstructions !== undefined)
              data.customerNote = dto.specialInstructions;
          }
          if (!data.requiresLoadingHelp && dto.requiresLoadingHelp === false)
            data.loadingWorkersCount = null;
          if (
            data.pickupLatitude === data.dropoffLatitude &&
            data.pickupLongitude === data.dropoffLongitude
          )
            throw new BadRequestException(
              'Pickup and dropoff must be different locations.',
            );
          await tx.transportRequest.update({ where: { id: requestId }, data });
          if (
            request.photos.some(
              (photo) => !dto.retainedPhotoIds.includes(photo.id),
            )
          ) {
            const removed = await tx.transportRequestPhoto.findMany({
              where: { requestId, id: { notIn: dto.retainedPhotoIds } },
              select: { storageKey: true },
            });
            removedStorageKeys.push(
              ...removed.flatMap((photo) =>
                photo.storageKey ? [photo.storageKey] : [],
              ),
            );
          }
          await tx.transportRequestPhoto.deleteMany({
            where: { requestId, id: { notIn: dto.retainedPhotoIds } },
          });
          if (files.length)
            await tx.transportRequestPhoto.createMany({
              data: files.map((file, index) => {
                const storageKey = relative(process.cwd(), file.path).replace(
                  /\\/g,
                  '/',
                );
                return {
                  requestId,
                  storageKey,
                  url: `/${storageKey}`,
                  originalName: file.originalname,
                  mimeType: file.mimetype,
                  sizeBytes: file.size,
                  sortOrder: request.photos.length + index + 1,
                };
              }),
            });
          const updated = await tx.transportRequest.findUniqueOrThrow({
            where: { id: requestId },
            select: {
              ...REQUEST_SELECT,
              service: {
                select: {
                  id: true,
                  key: true,
                  nameEn: true,
                  nameAr: true,
                  icon: true,
                },
              },
            },
          });
          await this.validateSubmittedRequest(updated);
          // Expire old matches; dispatch will reactivate only drivers matching the new details.
          await tx.driverRequestAlert.updateMany({
            where: { requestId },
            data: {
              status: DriverRequestAlertStatus.EXPIRED,
              acceptedAt: null,
              seenAt: null,
              ignoredAt: null,
            },
          });
          dispatch = await this.dispatchSubmittedRequestToEligibleDrivers(
            updated,
            true,
            tx,
            pendingEvents,
          );
          return updated;
        },
        { timeout: 30000 },
      );
    } catch (error) {
      await this.cleanupFiles(files);
      throw error;
    }
    await Promise.all(
      removedStorageKeys.map((key) =>
        unlink(`${process.cwd()}/${key}`).catch(() => undefined),
      ),
    );
    pendingEvents.forEach((emit) => emit());
    await this.notificationsService
      .notifyDriversAboutNewTransportRequest({
        drivers: dispatch.driverNotifications,
        updated: true,
      })
      .catch((error: unknown) => {
        this.logger.error(
          `Failed to notify drivers about edited request ${requestId}: ${error instanceof Error ? error.message : 'Unexpected error'}`,
        );
      });
    return this.toResponseDto(updatedRequest, dispatch.summary);
  }

  async submitCustomerRequest(
    input: SubmitCustomerRequestInput,
  ): Promise<CustomerRequestResponseDto> {
    if (!input.requestId.trim()) {
      throw new BadRequestException('requestId is required.');
    }

    const request = await this.prisma.transportRequest.findUnique({
      where: { id: input.requestId },
      select: REQUEST_SELECT,
    });

    if (!request) {
      throw new NotFoundException('Transport request not found.');
    }

    const requestOwner = await this.prisma.transportRequest.findUnique({
      where: { id: input.requestId },
      select: { customerId: true, status: true },
    });

    if (!requestOwner) {
      throw new NotFoundException('Transport request not found.');
    }

    if (requestOwner.customerId !== input.customerId) {
      throw new ForbiddenException(
        'You are not allowed to update this request.',
      );
    }

    if (requestOwner.status !== TransportRequestStatus.DRAFT) {
      throw new BadRequestException('Only draft requests can be submitted.');
    }

    await this.validateSubmittedRequest(request);

    const updatedRequest = await this.prisma.transportRequest.update({
      where: { id: input.requestId },
      data: {
        status: TransportRequestStatus.PENDING_QUOTES,
        submittedAt: new Date(),
        customerNote: input.customerNote?.trim() || request.customerNote,
      },
      select: {
        ...REQUEST_SELECT,
        service: {
          select: {
            id: true,
            key: true,
            nameEn: true,
            nameAr: true,
            icon: true,
          },
        },
      },
    });

    const dispatchResult =
      await this.dispatchSubmittedRequestToEligibleDrivers(updatedRequest);

    if (dispatchResult.driverNotifications.length === 0) {
      this.logger.warn(
        `Request ${updatedRequest.id} has no eligible drivers for a new request notification.`,
      );
    }

    await this.notificationsService
      .notifyDriversAboutNewTransportRequest({
        drivers: dispatchResult.driverNotifications,
      })
      .catch((error: unknown) => {
        this.logger.error(
          `Failed to notify drivers about request ${updatedRequest.id}: ${error instanceof Error ? error.message : 'Unexpected error'}`,
        );
      });

    return this.toResponseDto(updatedRequest, dispatchResult.summary);
  }

  async getCustomerRequestStatus(
    input: GetCustomerRequestStatusInput,
  ): Promise<CustomerRequestStatusResponseDto> {
    if (!input.requestId.trim()) {
      throw new BadRequestException('requestId is required.');
    }

    const request = await this.prisma.transportRequest.findUnique({
      where: { id: input.requestId, deletedByCustomerAt: null },
      select: REQUEST_STATUS_SELECT,
    });

    if (!request) {
      throw new NotFoundException('Transport request not found.');
    }

    if (request.customerId !== input.customerId) {
      throw new ForbiddenException('You are not allowed to view this request.');
    }

    const offerStats = await this.prisma.driverOffer.aggregate({
      where: {
        requestId: request.id,
        status: { in: [DriverOfferStatus.PENDING, DriverOfferStatus.ACCEPTED] },
      },
      _count: { id: true },
      _min: { price: true },
    });

    const lowestPriceDecimal = offerStats._min.price;
    const lowestOffer = lowestPriceDecimal
      ? await this.prisma.driverOffer.findFirst({
          where: {
            requestId: request.id,
            price: lowestPriceDecimal,
            status: {
              in: [DriverOfferStatus.PENDING, DriverOfferStatus.ACCEPTED],
            },
          },
          select: { id: true, currency: true },
          orderBy: { createdAt: 'asc' },
        })
      : null;

    return {
      ...this.toStatusResponseDto(request, {
        count: offerStats._count.id,
        lowestPrice: lowestPriceDecimal
          ? customerOfferPrice(
              lowestPriceDecimal,
              lowestOffer?.id === request.acceptedOfferId
                ? request.paymentHold
                : null,
            ).price
          : null,
        currency: lowestOffer?.currency ?? null,
      }),
      canEdit: await this.canEditRequest(input.requestId),
      payment: request.paymentHold
        ? await this.paymentsService.getRequestPayment(input)
        : null,
    };
  }

  async getCustomerRequestOffers(
    input: GetCustomerRequestOffersInput,
  ): Promise<CustomerRequestOffersResponseDto> {
    if (!input.requestId.trim()) {
      throw new BadRequestException('requestId is required.');
    }

    const request = await this.prisma.transportRequest.findUnique({
      where: { id: input.requestId, deletedByCustomerAt: null },
      select: {
        id: true,
        customerId: true,
        status: true,
        paymentHold: {
          select: {
            capturedAt: true,
            authorizedAt: true,
            confirmationStartedAt: true,
            confirmationState: true,
            authorizationDueAt: true,
            approvalDeadlineAt: true,
            authorizationExpiresAt: true,
            policyVersion: true,
            failureReason: true,
            acceptedOfferId: true,
            amount: true,
            customerPlatformFeeAmount: true,
          },
        },
      },
    });

    if (!request) {
      throw new NotFoundException('Transport request not found.');
    }

    if (request.customerId !== input.customerId) {
      throw new ForbiddenException(
        'You are not allowed to view offers for this request.',
      );
    }

    const offers = await this.prisma.driverOffer.findMany({
      where: { requestId: request.id },
      orderBy: [{ status: 'asc' }, { price: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        requestId: true,
        driverId: true,
        price: true,
        currency: true,
        estimatedPickupAt: true,
        estimatedDeliveryAt: true,
        estimatedDurationMinutes: true,
        message: true,
        status: true,
        createdAt: true,
        acceptedAt: true,
        driver: {
          select: {
            driverType: true,
            firstName: true,
            lastName: true,
            averageRating: true,
            profilePhotoUrl: true,
            vehicles: {
              where: { isActive: true },
              orderBy: { createdAt: 'asc' },
              take: 1,
              select: {
                documents: {
                  where: { type: 'VEHICLE_PHOTO' },
                  orderBy: { createdAt: 'asc' },
                  take: 1,
                  select: {
                    url: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    return {
      requestId: request.id,
      offers: offers.map((offer) =>
        this.toCustomerRequestOfferSummary(
          offer,
          driverDetailsAvailable(
            request.paymentHold?.capturedAt,
            request.status,
            Date.now(),
            request.paymentHold?.authorizedAt,
          ),
          request.paymentHold?.acceptedOfferId === offer.id
            ? request.paymentHold
            : null,
        ),
      ),
    };
  }

  async getCustomerRequestTracking(
    input: GetCustomerRequestTrackingInput,
  ): Promise<CustomerRequestTrackingResponseDto> {
    if (!input.requestId.trim()) {
      throw new BadRequestException('requestId is required.');
    }

    const request = await this.prisma.transportRequest.findUnique({
      where: { id: input.requestId, deletedByCustomerAt: null },
      select: {
        id: true,
        customerId: true,
        status: true,
        paymentHold: {
          select: {
            capturedAt: true,
            authorizedAt: true,
            confirmationStartedAt: true,
          },
        },
        assignedDriverId: true,
        pickupLatitude: true,
        pickupLongitude: true,
        pickupAddress: true,
        pickupPlaceId: true,
        dropoffLatitude: true,
        dropoffLongitude: true,
        dropoffAddress: true,
        dropoffPlaceId: true,
        nearDeliveryNotifiedAt: true,
        deliveredAt: true,
        deliveryConfirmedByCustomerAt: true,
        ratingAvailableAt: true,
        pickupProofImageUrl: true,
        deliveryProofImageUrl: true,
        updatedAt: true,
        driverRating: {
          select: {
            id: true,
          },
        },
        driverLocations: {
          orderBy: {
            recordedAt: 'desc',
          },
          take: 1,
          select: {
            latitude: true,
            longitude: true,
            heading: true,
            speed: true,
            accuracy: true,
            recordedAt: true,
          },
        },
        proofPhotos: {
          orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }],
          select: {
            id: true,
            type: true,
            url: true,
            mimeType: true,
            sizeBytes: true,
            sortOrder: true,
            createdAt: true,
          },
        },
        assignedDriver: {
          select: {
            driverType: true,
            firstName: true,
            lastName: true,
            vehicles: {
              where: { isActive: true },
              orderBy: { createdAt: 'asc' },
              take: 1,
              select: {
                documents: {
                  where: { type: DriverDocumentType.VEHICLE_PHOTO },
                  orderBy: { createdAt: 'asc' },
                  take: 1,
                  select: { url: true },
                },
              },
            },
          },
        },
      },
    });

    if (!request) {
      throw new NotFoundException('Transport request not found.');
    }

    if (request.customerId !== input.customerId) {
      throw new ForbiddenException(
        'You are not allowed to view tracking for this request.',
      );
    }

    const detailsAvailable = driverDetailsAvailable(
      request.paymentHold?.capturedAt,
      request.status,
      Date.now(),
      request.paymentHold?.authorizedAt,
    );
    const latestDriverLocation =
      request.assignedDriverId &&
      driverTrackingAvailable(
        request.paymentHold?.authorizedAt ?? request.paymentHold?.capturedAt,
        request.status,
      )
        ? (request.driverLocations[0] ?? null)
        : null;
    const pickupProofPhotos = this.toTrackingProofPhotoResponses(
      request.proofPhotos.filter(
        (photo) => photo.type === TransportProofPhotoType.PICKUP,
      ),
      request.pickupProofImageUrl,
      TransportProofPhotoType.PICKUP,
    );
    const deliveryProofPhotos = this.toTrackingProofPhotoResponses(
      request.proofPhotos.filter(
        (photo) => photo.type === TransportProofPhotoType.DELIVERY,
      ),
      request.deliveryProofImageUrl,
      TransportProofPhotoType.DELIVERY,
    );

    return {
      requestId: request.id,
      currentStatus: request.status,
      assignedDriverId: detailsAvailable ? request.assignedDriverId : null,
      driverType: request.assignedDriver
        ? request.assignedDriver.driverType === 'COMPANY'
          ? 'COMPANY'
          : 'PERSONAL'
        : null,
      driverName:
        detailsAvailable && request.assignedDriver
          ? `${request.assignedDriver.firstName ?? ''} ${request.assignedDriver.lastName ?? ''}`.trim() ||
            'Driver'
          : null,
      driverVehiclePhoto: detailsAvailable
        ? (request.assignedDriver?.vehicles[0]?.documents[0]?.url ?? null)
        : null,
      pickupLocation: {
        latitude: request.pickupLatitude,
        longitude: request.pickupLongitude,
        address: request.pickupAddress,
        placeId: request.pickupPlaceId,
      },
      deliveryLocation: {
        latitude: request.dropoffLatitude,
        longitude: request.dropoffLongitude,
        address: request.dropoffAddress,
        placeId: request.dropoffPlaceId,
      },
      latestDriverLocation: latestDriverLocation
        ? {
            latitude: latestDriverLocation.latitude,
            longitude: latestDriverLocation.longitude,
            heading: latestDriverLocation.heading,
            speed: latestDriverLocation.speed,
            accuracy: latestDriverLocation.accuracy,
            recordedAt: latestDriverLocation.recordedAt.toISOString(),
          }
        : null,
      pickupProofPhotos,
      deliveryProofPhotos,
      nearDeliveryNotifiedAt: request.nearDeliveryNotifiedAt
        ? request.nearDeliveryNotifiedAt.toISOString()
        : null,
      deliveryConfirmedByCustomerAt:
        request.deliveryConfirmedByCustomerAt?.toISOString() ?? null,
      deliveredAt: request.deliveredAt
        ? request.deliveredAt.toISOString()
        : null,
      ratingAvailable:
        Boolean(request.ratingAvailableAt) && !request.driverRating,
      updatedAt: request.updatedAt.toISOString(),
    };
  }

  async acceptDriverOffer(
    input: AcceptDriverOfferInput,
  ): Promise<CustomerAcceptOfferResponseDto> {
    if (!input.requestId.trim() || !input.offerId.trim()) {
      throw new BadRequestException('requestId and offerId are required.');
    }

    if (!input.confirm) {
      throw new BadRequestException('confirm must be true to accept an offer.');
    }

    const reserved = await this.furnitureReservations?.tryReserve(input);
    if (reserved) {
      try {
        this.tripsGateway.emitRequestClosedToDrivers(input.requestId);
      } catch (error) {
        this.logger.error(
          `Failed to notify drivers about reserved request ${input.requestId}.`,
          error instanceof Error ? error.stack : undefined,
        );
      }
      return reserved;
    }

    if (!input.paymentMethod) {
      throw new BadRequestException('paymentMethod is required.');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      if (tx.$queryRaw)
        await tx.$queryRaw`SELECT id FROM transport_requests WHERE id = ${input.requestId} FOR UPDATE`;
      const request = await tx.transportRequest.findUnique({
        where: { id: input.requestId },
        select: {
          id: true,
          customerId: true,
          status: true,
          acceptedOfferId: true,
          assignedDriverId: true,
          acceptedAt: true,
          paymentHold: {
            select: {
              id: true,
              status: true,
            },
          },
        },
      });

      if (!request) {
        throw new NotFoundException('Transport request not found.');
      }

      if (request.customerId !== input.customerId) {
        throw new ForbiddenException(
          'You are not allowed to accept offers for this request.',
        );
      }

      if (request.acceptedOfferId || request.assignedDriverId) {
        if (!request.acceptedOfferId || !request.assignedDriverId) {
          throw new ConflictException(
            'An offer has already been accepted for this request.',
          );
        }

        if (request.acceptedOfferId !== input.offerId) {
          throw new ConflictException(
            'A different offer has already been accepted for this request.',
          );
        }

        const [acceptedOffer, paymentHold] = await Promise.all([
          tx.driverOffer.findUnique({
            where: { id: request.acceptedOfferId },
            select: {
              id: true,
              requestId: true,
              driverId: true,
              status: true,
              price: true,
              currency: true,
              estimatedPickupAt: true,
              estimatedDeliveryAt: true,
              estimatedDurationMinutes: true,
              message: true,
              acceptedAt: true,
              createdAt: true,
            },
          }),
          tx.paymentHold.findUnique({
            where: { requestId: request.id },
            select: {
              id: true,
              requestId: true,
              acceptedOfferId: true,
              customerId: true,
              driverId: true,
              amount: true,
              customerPlatformFeeAmount: true,
              currency: true,
              confirmationStartedAt: true,
              confirmationState: true,
              authorizedAt: true,
              authorizationDueAt: true,
              approvalDeadlineAt: true,
              authorizationExpiresAt: true,
              paymentMethod: true,
              provider: true,
              status: true,
              stripePaymentIntentId: true,
              stripeClientSecret: true,
              stripeChargeId: true,
              createdAt: true,
              updatedAt: true,
            },
          }),
        ]);

        if (!acceptedOffer) {
          throw new NotFoundException('Accepted offer not found.');
        }

        if (!paymentHold) {
          throw new ConflictException(
            'Payment hold not found for the accepted offer.',
          );
        }

        if (!SUCCESSFUL_PAYMENT_HOLD_STATUSES.has(paymentHold.status)) {
          throw new ConflictException(
            'The accepted offer payment has not been collected successfully yet.',
          );
        }

        await this.chatService.ensureRoomForAcceptedOffer(tx, {
          transportRequestId: request.id,
          clientId: request.customerId,
          driverId: acceptedOffer.driverId,
          acceptedOfferId: acceptedOffer.id,
        });

        return {
          acceptedOffer,
          payment: this.toPaymentSummaryResponse(paymentHold),
          updatedRequest: {
            id: request.id,
            status: request.status,
            assignedDriverId: request.assignedDriverId,
            acceptedOfferId: request.acceptedOfferId,
            acceptedAt: request.acceptedAt ?? acceptedOffer.acceptedAt,
          },
          rejectedOffersCount: 0,
          rejectedOffers: [],
        };
      }

      if (!ACCEPTABLE_OFFER_REQUEST_STATUSES.includes(request.status)) {
        throw new BadRequestException(
          'Request is not in a state where offers can be accepted.',
        );
      }

      const pendingConfirmation = await tx.paymentHold.findUnique({
        where: { requestId: request.id },
      });
      if (pendingConfirmation?.confirmationStartedAt) {
        if (pendingConfirmation.acceptedOfferId !== input.offerId)
          throw new ConflictException(
            'A different offer is already being confirmed.',
          );
        const offer = await tx.driverOffer.findUniqueOrThrow({
          where: { id: input.offerId },
        });
        const payment =
          this.paymentsService.getPaymentSummary(pendingConfirmation);
        return {
          acceptedOffer: offer,
          payment,
          updatedRequest: {
            id: request.id,
            status: request.status,
            assignedDriverId: null,
            acceptedOfferId: null,
            acceptedAt: null,
          },
          rejectedOffersCount: 0,
          rejectedOffers: [],
        };
      }
      if (
        request.paymentHold &&
        !RETRYABLE_PAYMENT_HOLD_STATUSES.has(request.paymentHold.status)
      ) {
        throw new ConflictException(
          'A payment attempt is already in progress for this request.',
        );
      }

      if (request.paymentHold) {
        await tx.paymentHold.delete({
          where: { id: request.paymentHold.id },
        });
        await tx.transportRequest.update({
          where: { id: request.id },
          data: {
            paymentStatus: null,
            paymentMethod: null,
            heldAmount: null,
            capturedAmount: null,
            paymentHoldId: null,
            stripePaymentIntentId: null,
          },
        });
      }

      const offer = await tx.driverOffer.findUnique({
        where: { id: input.offerId },
        select: {
          id: true,
          requestId: true,
          driverId: true,
          status: true,
          price: true,
          currency: true,
          estimatedPickupAt: true,
          estimatedDeliveryAt: true,
          estimatedDurationMinutes: true,
          message: true,
          acceptedAt: true,
          createdAt: true,
        },
      });

      if (!offer) {
        throw new NotFoundException('Offer not found.');
      }

      if (offer.requestId !== request.id) {
        throw new BadRequestException('Offer does not belong to this request.');
      }

      if (offer.status !== DriverOfferStatus.PENDING) {
        throw new BadRequestException('Only pending offers can be accepted.');
      }

      const driverProfile = await tx.driverProfile.findUnique({
        where: { id: offer.driverId },
        select: {
          id: true,
          status: true,
          isProfileCompleted: true,
          availability: {
            select: {
              isOnline: true,
            },
          },
          vehicles: {
            where: APPROVED_MATCHING_VEHICLE_WHERE,
            select: { id: true },
            take: 1,
          },
        },
      });

      if (!driverProfile || !driverProfile.isProfileCompleted) {
        throw new BadRequestException('Offer driver is no longer eligible.');
      }

      if (
        driverProfile.status === DriverStatus.SUSPENDED ||
        driverProfile.status === DriverStatus.REJECTED
      ) {
        throw new BadRequestException('Offer driver is no longer eligible.');
      }

      if (driverProfile.vehicles.length === 0) {
        throw new BadRequestException(
          'Offer driver must have at least one complete active vehicle.',
        );
      }

      if (driverProfile.status !== DriverStatus.APPROVED) {
        throw new BadRequestException('Offer driver must be approved.');
      }

      if (!driverProfile.availability || !driverProfile.availability.isOnline) {
        throw new BadRequestException(
          'Offer driver must be online and available.',
        );
      }

      const payment = await this.paymentsService.createHoldForAcceptedOffer(
        tx,
        {
          customerId: input.customerId,
          requestId: request.id,
          acceptedOfferId: offer.id,
          driverId: offer.driverId,
          amount: offer.price,
          currency: offer.currency,
          paymentMethod: input.paymentMethod!,
          stripePaymentMethodId: input.stripePaymentMethodId,
          policyVersion: input.policyVersion,
        },
      );
      return {
        acceptedOffer: offer,
        payment,
        updatedRequest: {
          id: request.id,
          status: request.status,
          assignedDriverId: null,
          acceptedOfferId: null,
          acceptedAt: null,
        },
        rejectedOffersCount: 0,
        rejectedOffers: [],
      };
    });

    const response = {
      request: {
        id: result.updatedRequest.id,
        status: result.updatedRequest.status,
        assignedDriverId: result.updatedRequest.assignedDriverId,
        acceptedOfferId: result.updatedRequest.acceptedOfferId,
        acceptedAt: result.updatedRequest.acceptedAt
          ? result.updatedRequest.acceptedAt.toISOString()
          : null,
      },
      acceptedOffer: this.toAcceptedOfferResponse(
        result.acceptedOffer,
        result.payment,
      ),
      payment: result.payment,
      rejectedOffersCount: result.rejectedOffersCount,
      nextStep:
        result.payment.confirmation &&
        result.payment.confirmation.state !== 'CAPTURED'
          ? ('WAIT_CONFIRMATION' as const)
          : result.updatedRequest.assignedDriverId
            ? ('TRACK_REQUEST' as const)
            : ('CONFIRM_PAYMENT' as const),
    };
    try {
      this.tripsGateway.emitPaymentHeld(input.customerId, result.payment);
    } catch (error) {
      this.logger.error(
        `Failed to emit payment held event for request ${result.updatedRequest.id}.`,
        error instanceof Error ? error.stack : undefined,
      );
    }

    return response;
  }

  async finalizeAcceptedOfferPayment(
    input: FinalizeAcceptedOfferPaymentInput,
  ): Promise<CustomerAcceptOfferResponseDto> {
    const reserved = await this.furnitureReservations?.finalize(
      input.customerId,
      input.requestId,
    );
    if (reserved) return reserved;
    let alreadyAssigned = false;
    let result: {
      acceptedOffer: AcceptedOfferSource;
      payment: PaymentSummaryDto;
      updatedRequest: {
        id: string;
        status: TransportRequestStatus;
        assignedDriverId: string | null;
        acceptedOfferId: string | null;
        acceptedAt: Date | null;
      };
      rejectedOffersCount: number;
      rejectedOffers: { id: string; driverId: string }[];
    };

    try {
      result = await this.prisma.$transaction(async (tx) => {
        if (tx.$queryRaw)
          await tx.$queryRaw`SELECT id FROM transport_requests WHERE id = ${input.requestId} FOR UPDATE`;
        const request = await tx.transportRequest.findUnique({
          where: { id: input.requestId },
          select: {
            id: true,
            customerId: true,
            status: true,
            acceptedOfferId: true,
            assignedDriverId: true,
            acceptedAt: true,
            paymentHold: {
              select: {
                id: true,
                requestId: true,
                acceptedOfferId: true,
                confirmationState: true,
                confirmationStartedAt: true,
                authorizedAt: true,
                authorizationDueAt: true,
                approvalDeadlineAt: true,
                authorizationExpiresAt: true,
                status: true,
                customerId: true,
                driverId: true,
                amount: true,
                customerPlatformFeeAmount: true,
                currency: true,
                paymentMethod: true,
                provider: true,
                stripePaymentIntentId: true,
                stripeClientSecret: true,
                stripeChargeId: true,
                createdAt: true,
                updatedAt: true,
              },
            },
          },
        });

        if (!request) {
          throw new NotFoundException('Transport request not found.');
        }

        if (request.customerId !== input.customerId) {
          throw new ForbiddenException(
            'You are not allowed to finalize this request.',
          );
        }

        if (!request.paymentHold) {
          throw new BadRequestException('Payment hold not found.');
        }

        if (request.status === 'CANCELLED')
          throw new ConflictException('Cancelled bookings cannot be assigned.');
        if (
          request.paymentHold.confirmationStartedAt &&
          request.paymentHold.confirmationState !== 'CONFIRMED' &&
          request.paymentHold.confirmationState !== 'CAPTURED'
        )
          throw new ConflictException('Booking funds are not secured yet.');
        if (!SUCCESSFUL_PAYMENT_HOLD_STATUSES.has(request.paymentHold.status)) {
          throw new BadRequestException(
            'Payment has not been collected successfully.',
          );
        }

        if (request.acceptedOfferId && request.assignedDriverId) {
          alreadyAssigned = true;
          const acceptedOffer = await tx.driverOffer.findUniqueOrThrow({
            where: { id: request.acceptedOfferId },
            select: {
              id: true,
              requestId: true,
              driverId: true,
              price: true,
              currency: true,
              estimatedPickupAt: true,
              estimatedDeliveryAt: true,
              estimatedDurationMinutes: true,
              message: true,
              status: true,
              acceptedAt: true,
              createdAt: true,
            },
          });

          return {
            acceptedOffer,
            payment: this.toPaymentSummaryResponse(request.paymentHold),
            updatedRequest: {
              id: request.id,
              status: request.status,
              assignedDriverId: request.assignedDriverId,
              acceptedOfferId: request.acceptedOfferId,
              acceptedAt: request.acceptedAt,
            },
            rejectedOffersCount: 0,
            rejectedOffers: [],
          };
        }

        if (!ACCEPTABLE_OFFER_REQUEST_STATUSES.includes(request.status)) {
          throw new BadRequestException(
            'Request is not in a state where offers can be accepted.',
          );
        }

        const offer = await tx.driverOffer.findUnique({
          where: { id: request.paymentHold.acceptedOfferId },
          select: {
            id: true,
            requestId: true,
            driverId: true,
            status: true,
            price: true,
            currency: true,
            estimatedPickupAt: true,
            estimatedDeliveryAt: true,
            estimatedDurationMinutes: true,
            message: true,
            acceptedAt: true,
            createdAt: true,
          },
        });

        if (!offer) {
          throw new NotFoundException('Offer not found.');
        }

        if (offer.status !== DriverOfferStatus.PENDING) {
          throw new BadRequestException(
            'Only pending offers can be finalized.',
          );
        }

        const acceptedAt = new Date();
        const acceptedOffer = await tx.driverOffer.update({
          where: { id: offer.id },
          data: {
            status: DriverOfferStatus.ACCEPTED,
            acceptedAt,
            rejectedAt: null,
            cancelledAt: null,
          },
          select: {
            id: true,
            requestId: true,
            driverId: true,
            price: true,
            currency: true,
            estimatedPickupAt: true,
            estimatedDeliveryAt: true,
            estimatedDurationMinutes: true,
            message: true,
            status: true,
            acceptedAt: true,
            createdAt: true,
          },
        });

        const rejectedPendingOffers = await tx.driverOffer.findMany({
          where: {
            requestId: request.id,
            id: { not: offer.id },
            status: DriverOfferStatus.PENDING,
          },
          select: {
            id: true,
            driverId: true,
          },
        });

        const rejectedOffers = await tx.driverOffer.updateMany({
          where: {
            requestId: request.id,
            id: { not: offer.id },
            status: DriverOfferStatus.PENDING,
          },
          data: {
            status: DriverOfferStatus.REJECTED,
            rejectedAt: acceptedAt,
          },
        });

        const updatedRequest = await tx.transportRequest.update({
          where: { id: request.id },
          data: {
            status: TransportRequestStatus.DRIVER_GOING_TO_PICKUP,
            assignedDriverId: offer.driverId,
            acceptedOfferId: offer.id,
            acceptedAt,
          },
          select: {
            id: true,
            status: true,
            assignedDriverId: true,
            acceptedOfferId: true,
            acceptedAt: true,
          },
        });

        await this.chatService.ensureRoomForAcceptedOffer(tx, {
          transportRequestId: request.id,
          clientId: request.customerId,
          driverId: offer.driverId,
          acceptedOfferId: offer.id,
        });

        return {
          acceptedOffer,
          payment: this.toPaymentSummaryResponse(request.paymentHold),
          updatedRequest,
          rejectedOffersCount: rejectedOffers.count,
          rejectedOffers: rejectedPendingOffers,
        };
      });
    } catch (error) {
      try {
        const request = await this.prisma.transportRequest.findUnique({
          where: { id: input.requestId },
          select: {
            customerId: true,
            assignedDriverId: true,
            acceptedOfferId: true,
            paymentHold: {
              select: {
                id: true,
                confirmationStartedAt: true,
                status: true,
              },
            },
          },
        });

        if (
          request &&
          request.customerId === input.customerId &&
          !request.assignedDriverId &&
          !request.acceptedOfferId &&
          request.paymentHold &&
          !(
            'confirmationStartedAt' in request.paymentHold &&
            request.paymentHold.confirmationStartedAt
          ) &&
          ACTIVE_PAYMENT_HOLD_STATUSES.has(request.paymentHold.status)
        ) {
          await this.paymentsService.cancelRequestPayment({
            customerId: input.customerId,
            requestId: input.requestId,
          });
        }
      } catch (cleanupError) {
        this.logger.error(
          `Failed to rollback payment hold for request ${input.requestId} after finalize error.`,
          cleanupError instanceof Error ? cleanupError.stack : undefined,
        );
      }

      throw error;
    }

    if (
      !result.updatedRequest.assignedDriverId ||
      !result.updatedRequest.acceptedOfferId ||
      !result.updatedRequest.acceptedAt
    ) {
      throw new BadRequestException(
        'Request assignment failed after payment authorization.',
      );
    }

    const acceptedRequest = await this.prisma.transportRequest.findUnique({
      where: { id: result.updatedRequest.id },
      select: {
        pickupLatitude: true,
        pickupLongitude: true,
        pickupAddress: true,
        dropoffLatitude: true,
        dropoffLongitude: true,
        dropoffAddress: true,
        service: {
          select: {
            nameEn: true,
          },
        },
        assignedDriver: {
          select: {
            userId: true,
          },
        },
      },
    });

    const response = {
      request: {
        id: result.updatedRequest.id,
        status: result.updatedRequest.status,
        assignedDriverId: result.updatedRequest.assignedDriverId,
        acceptedOfferId: result.updatedRequest.acceptedOfferId,
        acceptedAt: result.updatedRequest.acceptedAt.toISOString(),
      },
      acceptedOffer: this.toAcceptedOfferResponse(
        result.acceptedOffer,
        result.payment,
      ),
      payment: result.payment,
      rejectedOffersCount: result.rejectedOffersCount,
      nextStep: 'TRACK_REQUEST' as const,
    };

    if (alreadyAssigned) return response;
    try {
      this.tripsGateway.emitRequestClosedToDrivers(result.updatedRequest.id);
      this.tripsGateway.emitOfferAccepted(
        {
          tripId: result.updatedRequest.id,
          acceptedOfferId: result.updatedRequest.acceptedOfferId,
          driverId: result.updatedRequest.assignedDriverId,
          customerId: input.customerId,
          agreedPrice: Number(result.acceptedOffer.price),
          currency: result.acceptedOffer.currency,
          pickupLocation: {
            latitude: acceptedRequest?.pickupLatitude ?? 0,
            longitude: acceptedRequest?.pickupLongitude ?? 0,
            address: acceptedRequest?.pickupAddress ?? null,
          },
          dropoffLocation: {
            latitude: acceptedRequest?.dropoffLatitude ?? 0,
            longitude: acceptedRequest?.dropoffLongitude ?? 0,
            address: acceptedRequest?.dropoffAddress ?? null,
          },
          status: result.updatedRequest.status,
        },
        {
          tripId: result.updatedRequest.id,
          status: result.updatedRequest.status,
          updatedAt: result.updatedRequest.acceptedAt.toISOString(),
        },
      );

      for (const rejectedOffer of result.rejectedOffers) {
        this.tripsGateway.emitOfferRejected({
          requestId: result.updatedRequest.id,
          offerId: rejectedOffer.id,
          driverId: rejectedOffer.driverId,
          status: DriverOfferStatus.REJECTED,
          rejectedAt: result.updatedRequest.acceptedAt.toISOString(),
        });
      }

      this.tripsGateway.emitRequestDriverSelected(input.customerId, response);
    } catch (error) {
      this.logger.error(
        `Failed to emit finalized payment events for request ${result.updatedRequest.id}.`,
        error instanceof Error ? error.stack : undefined,
      );
    }

    await this.notificationsService.notifyCustomerTripUpdate(
      result.updatedRequest.id,
      'DRIVER_GOING_TO_PICKUP',
    );

    const selectedDriverUserId = acceptedRequest?.assignedDriver?.userId;
    if (!selectedDriverUserId) {
      this.logger.error(
        `Cannot notify selected driver for request ${result.updatedRequest.id}: assigned driver user was not found.`,
      );
    } else if (!result.payment.confirmation) {
      void this.notificationsService
        .notifyDriverSelected({
          driverUserId: selectedDriverUserId,
          requestId: result.updatedRequest.id,
          serviceType: acceptedRequest?.service?.nameEn ?? null,
        })
        .catch((notificationError: unknown) => {
          this.logger.error(
            `Failed to notify selected driver for request ${result.updatedRequest.id}: ${notificationError instanceof Error ? notificationError.message : 'Unexpected error'}`,
          );
        });
    }

    return response;
  }

  async getCustomerHome(
    input: GetCustomerHomeInput,
  ): Promise<CustomerHomeResponseDto> {
    const customer = await this.prisma.user.findUnique({
      where: { id: input.customerId },
      select: {
        id: true,
        name: true,
        email: true,
        phoneNumber: true,
        countryCode: true,
      },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found.');
    }

    const [
      activeRequest,
      recentRequests,
      totalRequests,
      activeRequests,
      completedRequests,
      cancelledRequests,
      pendingQuotesRequests,
    ] = await this.prisma.$transaction([
      this.prisma.transportRequest.findFirst({
        where: {
          customerId: input.customerId,
          deletedByCustomerAt: null,
          status: { in: ACTIVE_REQUEST_STATUSES },
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          status: true,
          pickupAddress: true,
          dropoffAddress: true,
          scheduledPickupAt: true,
          scheduledDeliveryAt: true,
          scheduleTimeZone: true,
          submittedAt: true,
          createdAt: true,
          service: {
            select: {
              key: true,
              nameEn: true,
            },
          },
        },
      }),
      this.prisma.transportRequest.findMany({
        where: {
          customerId: input.customerId,
          deletedByCustomerAt: null,
          status: { not: 'RESERVED' },
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          status: true,
          pickupAddress: true,
          dropoffAddress: true,
          scheduledPickupAt: true,
          scheduledDeliveryAt: true,
          scheduleTimeZone: true,
          submittedAt: true,
          createdAt: true,
          service: {
            select: {
              key: true,
              nameEn: true,
            },
          },
        },
      }),
      this.prisma.transportRequest.count({
        where: { customerId: input.customerId },
      }),
      this.prisma.transportRequest.count({
        where: {
          customerId: input.customerId,
          deletedByCustomerAt: null,
          status: { in: ACTIVE_REQUEST_STATUSES },
        },
      }),
      this.prisma.transportRequest.count({
        where: {
          customerId: input.customerId,
          deletedByCustomerAt: null,
          status: TransportRequestStatus.DELIVERED,
        },
      }),
      this.prisma.transportRequest.count({
        where: {
          customerId: input.customerId,
          deletedByCustomerAt: null,
          status: TransportRequestStatus.CANCELLED,
        },
      }),
      this.prisma.transportRequest.count({
        where: {
          customerId: input.customerId,
          deletedByCustomerAt: null,
          status: TransportRequestStatus.PENDING_QUOTES,
        },
      }),
    ]);

    return {
      customer: {
        id: customer.id,
        fullName: customer.name ?? null,
        email: customer.email.endsWith('@customers.transpo24.local')
          ? null
          : customer.email,
        phone: customer.phoneNumber,
        countryCode: customer.countryCode,
        avatarUrl: null,
      },
      activeRequest: activeRequest
        ? this.toCustomerHomeRequestSummary(activeRequest, false)
        : null,
      recentRequests: recentRequests.map((request) =>
        this.toCustomerHomeRequestSummary(request, true),
      ),
      counters: {
        totalRequests,
        activeRequests,
        completedRequests,
        cancelledRequests,
        pendingQuotesRequests,
      },
      notifications: {
        unreadCount: await this.prisma.customerNotification.count({
          where: { userId: input.customerId, readAt: null },
        }),
      },
    };
  }

  async listCustomerRequests(
    input: ListCustomerRequestsInput,
  ): Promise<CustomerHomeRequestSummaryDto[]> {
    const requests = await this.prisma.transportRequest.findMany({
      where: { customerId: input.customerId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        pickupAddress: true,
        dropoffAddress: true,
        scheduledPickupAt: true,
        scheduledDeliveryAt: true,
        scheduleTimeZone: true,
        submittedAt: true,
        createdAt: true,
        service: {
          select: {
            key: true,
            nameEn: true,
          },
        },
      },
    });

    return requests.map((request) =>
      this.toCustomerHomeRequestSummary(request, true),
    );
  }

  async deleteCustomerRequest(
    input: DeleteCustomerRequestInput,
  ): Promise<void> {
    const request = await this.prisma.transportRequest.findUnique({
      where: { id: input.requestId },
      select: {
        id: true,
        customerId: true,
        status: true,
        paymentHold: {
          select: { id: true },
        },
        driverAlerts: {
          select: {
            driverId: true,
          },
        },
      },
    });

    if (!request) {
      throw new NotFoundException('Transport request not found.');
    }

    if (request.customerId !== input.customerId) {
      throw new ForbiddenException(
        'You are not allowed to delete this request.',
      );
    }

    if (!DELETABLE_REQUEST_STATUSES.includes(request.status)) {
      throw new ConflictException('Only unassigned requests can be deleted.');
    }

    const changed = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM transport_requests WHERE id = ${request.id} FOR UPDATE`;
      const current = await tx.transportRequest.findUnique({
        where: { id: request.id },
        include: { paymentHold: true },
      });
      if (!current || current.customerId !== input.customerId)
        throw new ForbiddenException('This request is not available.');
      if (current.deletedByCustomerAt) return false;
      if (!DELETABLE_REQUEST_STATUSES.includes(current.status))
        throw new ConflictException('Only unassigned requests can be deleted.');
      const active = current.paymentHold;
      if (
        active &&
        ((active.confirmationStartedAt &&
          active.confirmationState !== 'CANCELLED') ||
          ![
            'PAYMENT_CANCELLED',
            'PAYMENT_REFUNDED',
            'PAYMENT_CAPTURED',
            'PAYMENT_PARTIALLY_REFUNDED',
            'PAYMENT_FAILED',
          ].includes(active.status))
      )
        throw new ConflictException(
          'Cancel or reconcile the booking before deleting it.',
        );
      // Customer deletion hides the request. Financial rows and provider/ledger links are retained.
      await tx.transportRequest.update({
        where: { id: request.id },
        data: {
          deletedByCustomerAt: new Date(),
          status: ['CANCELLED', 'EXPIRED'].includes(current.status)
            ? current.status
            : 'CANCELLED',
        },
      });
      await tx.customerNotification.deleteMany({
        where: {
          userId: input.customerId,
          OR: [
            { data: { path: ['requestId'], equals: request.id } },
            { data: { path: ['tripId'], equals: request.id } },
            { data: { path: ['transportRequestId'], equals: request.id } },
          ],
        },
      });
      return true;
    });
    if (!changed) return;

    const uniqueDriverIds = [
      ...new Set(request.driverAlerts.map((alert) => alert.driverId)),
    ];
    for (const driverId of uniqueDriverIds) {
      this.tripsGateway.emitRequestDeleted(driverId, {
        requestId: request.id,
      });
    }
  }

  private async cleanupFiles(files: MulterFile[]): Promise<void> {
    await Promise.all(
      files.map(async (file) => unlink(file.path).catch(() => undefined)),
    );
  }

  private toPhotoResponses(
    photos: Array<{
      id: string;
      url: string;
      mimeType: string;
      sizeBytes: number;
      sortOrder: number;
      createdAt: Date;
    }>,
  ): RequestPhotoResponse[] {
    return photos.map((photo) => ({
      id: photo.id,
      url: photo.url,
      mimeType: photo.mimeType,
      sizeBytes: photo.sizeBytes,
      sortOrder: photo.sortOrder,
      createdAt: photo.createdAt.toISOString(),
    }));
  }

  private toTrackingProofPhotoResponses(
    photos: Array<{
      id: string;
      type: TransportProofPhotoType;
      url: string;
      mimeType: string;
      sizeBytes: number;
      sortOrder: number;
      createdAt: Date;
    }>,
    legacyUrl: string | null,
    type: TransportProofPhotoType,
  ): RequestProofPhotoDto[] {
    if (photos.length > 0) {
      return photos.map((photo) => ({
        id: photo.id,
        type: photo.type,
        url: photo.url,
        mimeType: photo.mimeType,
        sizeBytes: photo.sizeBytes,
        sortOrder: photo.sortOrder,
        createdAt: photo.createdAt.toISOString(),
      }));
    }

    if (!legacyUrl) {
      return [];
    }

    return [
      {
        id: `legacy-${type.toLowerCase()}`,
        type,
        url: legacyUrl,
        mimeType: 'image/*',
        sizeBytes: 0,
        sortOrder: 1,
        createdAt: new Date(0).toISOString(),
      },
    ];
  }

  private toLocationResponse(
    latitude: number | null,
    longitude: number | null,
    address: string | null,
    placeId: string | null,
  ): RequestLocationResponse {
    return {
      latitude,
      longitude,
      address,
      placeId,
    };
  }

  private toResponseDto(
    request: TransportRequestResponseSource,
    dispatchSummary?: DispatchSummary,
  ): CustomerRequestResponseDto {
    const schedule: ScheduleResponse = {
      isImmediate: request.isImmediate,
      scheduledDeliveryAt: request.scheduledDeliveryAt?.toISOString() ?? null,
      scheduledPickupAt: request.scheduledPickupAt
        ? request.scheduledPickupAt.toISOString()
        : null,
    };

    const itemDetails: ItemDetailsResponse = {
      title: request.itemTitle,
      description: request.itemDescription,
      type: request.itemType,
      brand: request.itemBrand,
      model: request.itemModel,
      year: request.itemYear,
      condition: request.itemCondition,
      weightKg: request.itemWeightKg,
      dimensions: {
        lengthCm: request.itemLengthCm,
        widthCm: request.itemWidthCm,
        heightCm: request.itemHeightCm,
      },
      requiresLoadingHelp: request.requiresLoadingHelp,
      loadingWorkersCount: request.loadingWorkersCount,
      specialInstructions: request.specialInstructions,
    };

    const motorcycleDetails =
      request.itemType === ItemType.MOTORCYCLE ||
      request.motorcycleType !== null ||
      request.motorcycleChassisNumber !== null ||
      request.motorcycleCondition !== null ||
      request.requiresSpecialWrapping ||
      request.requiresDedicatedCarrier
        ? {
            type: request.motorcycleType,
            chassisNumber: request.motorcycleChassisNumber,
            condition: request.motorcycleCondition,
            requiresSpecialWrapping: request.requiresSpecialWrapping,
            requiresDedicatedCarrier: request.requiresDedicatedCarrier,
          }
        : undefined;

    const goodsDetails =
      request.itemType === ItemType.GOODS ||
      request.goodsShipmentSize !== null ||
      request.goodsDescription !== null ||
      request.goodsApproximateWeightKg !== null ||
      request.goodsNumberOfPieces !== null ||
      request.goodsIsFragile ||
      request.goodsRequiresRefrigeration ||
      request.goodsHeavyShipmentType !== null
        ? {
            shipmentSize: request.goodsShipmentSize,
            goodsDescription: request.goodsDescription,
            approximateWeightKg: request.goodsApproximateWeightKg,
            numberOfPieces: request.goodsNumberOfPieces,
            isFragile: request.goodsIsFragile,
            requiresRefrigeration: request.goodsRequiresRefrigeration,
            heavyShipmentType: request.goodsHeavyShipmentType,
          }
        : undefined;

    const furnitureDetails =
      request.itemType === ItemType.FURNITURE ||
      request.furnitureDescription !== null ||
      request.furnitureApproximateItemCount !== null ||
      request.furnitureNeedsHelpers ||
      request.furnitureCustomerCanHelpLoading
        ? {
            description: request.furnitureDescription,
            approximateItemCount: request.furnitureApproximateItemCount,
            needsHelpers: request.furnitureNeedsHelpers,
            movingDate: request.scheduledPickupAt
              ? request.scheduledPickupAt.toISOString()
              : null,
            customerCanHelpLoading: request.furnitureCustomerCanHelpLoading,
          }
        : undefined;

    return {
      id: request.id,
      serviceId: request.serviceId,
      status: request.status,
      submittedAt: request.submittedAt
        ? request.submittedAt.toISOString()
        : null,
      pickupLocation: this.toLocationResponse(
        request.pickupLatitude,
        request.pickupLongitude,
        request.pickupAddress,
        request.pickupPlaceId,
      ),
      dropoffLocation: this.toLocationResponse(
        request.dropoffLatitude,
        request.dropoffLongitude,
        request.dropoffAddress,
        request.dropoffPlaceId,
      ),
      schedule,
      itemDetails,
      vehicleDetails: {
        vin: request.vehicleVin,
        brand: request.vehicleBrand,
        model: request.vehicleModel,
        series: request.vehicleSeries,
        variant: request.vehicleVariant,
        manufactureYear: request.vehicleManufactureYear,
        estimatedWeightKg: request.vehicleEstimatedWeightKg,
        bodyType: request.vehicleBodyType,
        dataSource: request.vehicleDataSource,
        condition: request.vehicleCondition,
        conditionNotes: request.vehicleConditionNotes,
        mobility: request.vehicleMobility ?? null,
        issues: request.vehicleIssues ?? [],
        transmission: request.vehicleTransmission ?? null,
      },
      motorcycleDetails,
      goodsDetails,
      furnitureDetails,
      photos: this.toPhotoResponses(request.photos),
      dispatchSummary,
    };
  }

  private toMotorcycleRequestTitle(motorcycleType: MotorcycleType): string {
    switch (motorcycleType) {
      case MotorcycleType.SPORT_BIKE:
        return 'Sport bike transport';
      case MotorcycleType.CRUISER:
        return 'Cruiser transport';
      case MotorcycleType.ELECTRIC_MOTORCYCLE:
        return 'Electric motorcycle transport';
      case MotorcycleType.SCOOTER:
        return 'Scooter transport';
      case MotorcycleType.OTHER:
      default:
        return 'Motorcycle transport';
    }
  }

  private assertVehicleConditionForService(input: {
    serviceKey: ServiceKey;
    vehicleCondition?: VehicleCondition;
  }): void {
    if (
      input.serviceKey === ServiceKey.VEHICLE_TRANSPORT &&
      !input.vehicleCondition
    ) {
      throw new BadRequestException(
        'vehicleCondition is required for vehicle transport requests.',
      );
    }
  }

  private toStatusResponseDto(
    request: TransportRequestStatusResponseSource,
    offersSummary?: {
      count: number;
      lowestPrice: number | null;
      currency: string | null;
    },
  ): CustomerRequestStatusResponseDto {
    const baseResponse = this.toResponseDto(request);
    const detailsAvailable = driverDetailsAvailable(
      request.paymentHold?.capturedAt,
      request.status,
      Date.now(),
      request.paymentHold?.authorizedAt,
    );
    const driverName =
      detailsAvailable && request.assignedDriver
        ? `${request.assignedDriver.firstName ?? ''} ${request.assignedDriver.lastName ?? ''}`.trim() ||
          'Driver'
        : null;
    const primaryVehicle = detailsAvailable
      ? (request.assignedDriver?.vehicles[0] ?? null)
      : null;
    const vehicleInfo = primaryVehicle
      ? `${primaryVehicle.make} ${primaryVehicle.model} (${primaryVehicle.plateNumber})`
      : null;
    const latestLocation =
      request.assignedDriverId &&
      driverTrackingAvailable(
        request.paymentHold?.authorizedAt ?? request.paymentHold?.capturedAt,
        request.status,
      )
        ? (request.driverLocations[0] ?? null)
        : null;

    return {
      ...baseResponse,
      reservation: reservationSummary(request),
      deferredFurnitureEligible:
        request.service.key === ServiceKey.FURNITURE_TRANSPORT &&
        shouldDeferTransportPayment(
          request.service.key,
          request.scheduledPickupAt,
          request.scheduleTimeZone ?? null,
        ),
      deferredReservationEligible: shouldDeferTransportPayment(
        request.service.key,
        request.scheduledPickupAt,
        request.scheduleTimeZone ?? null,
      ),
      canEdit: false,
      paymentPolicy: paymentPolicy(
        request.paymentHold
          ? Boolean(request.paymentHold.confirmationStartedAt)
          : undefined,
        request.paymentHold?.policyVersion ??
          (request.paymentHold ? 'immediate-capture-v1' : undefined),
      ),
      confirmation: request.paymentHold
        ? confirmationSummary(request.paymentHold)
        : null,
      cancellation: this.toCancellationStatus(request),
      service: {
        id: request.service.id,
        key: request.service.key,
        nameEn: request.service.nameEn,
        nameAr: request.service.nameAr,
        icon: request.service.icon ?? null,
      },
      statusLabel: STATUS_LABELS[request.status] ?? request.status,
      createdAt: request.createdAt.toISOString(),
      updatedAt: request.updatedAt.toISOString(),
      quotesSummary: {
        count: offersSummary?.count ?? 0,
        lowestPrice: offersSummary?.lowestPrice ?? null,
        currency: offersSummary?.currency ?? null,
        hasOffers: (offersSummary?.count ?? 0) > 0,
      },
      driverDetailsAvailable: detailsAvailable,
      driverDetailsAvailableAt:
        request.paymentHold?.authorizedAt?.toISOString() ??
        (request.paymentHold?.capturedAt
          ? new Date(
              request.paymentHold.capturedAt.getTime() + 10 * 60 * 1000,
            ).toISOString()
          : null),
      driverSummary: {
        driverType: request.assignedDriver
          ? request.assignedDriver.driverType === 'COMPANY'
            ? 'COMPANY'
            : 'PERSONAL'
          : null,
        assigned: Boolean(request.assignedDriverId),
        driverId: detailsAvailable ? request.assignedDriverId : null,
        driverName: driverName || null,
        vehicleInfo,
      },
      trackingSummary: {
        available: Boolean(latestLocation),
        currentLatitude: latestLocation?.latitude ?? null,
        currentLongitude: latestLocation?.longitude ?? null,
        lastUpdatedAt: latestLocation
          ? latestLocation.recordedAt.toISOString()
          : null,
      },
    };
  }

  private toCancellationStatus(
    request: TransportRequestStatusResponseSource,
  ): CustomerRequestStatusResponseDto['cancellation'] {
    if (request.status === TransportRequestStatus.CANCELLED) {
      return {
        canCancelCollectedTrip: false,
        reason: 'Trip already cancelled.',
        refundPreview: null,
        action: 'NONE',
      };
    }

    if (request.paymentSettlement?.requiresManualReview) {
      return {
        canCancelCollectedTrip: false,
        reason: 'This trip requires manual review.',
        refundPreview: null,
        action: 'NONE',
      };
    }

    if (
      request.itemPickedUpAt ||
      POST_PICKUP_REQUEST_STATUSES.has(request.status)
    ) {
      return {
        canCancelCollectedTrip: false,
        reason:
          'Cancellation after pickup is unavailable. The trip continues to delivery and the full fare remains payable.',
        refundPreview: null,
        action: 'NONE',
      };
    }

    if (request.paymentHold?.confirmationStartedAt) {
      const hold = request.paymentHold;
      const newFee = customerCancellationAmounts(
        hold.amount,
        hold.customerPlatformFeeAmount,
        request.scheduledPickupAt,
        request.isImmediate,
        Date.now(),
        !request.assignedDriverId ||
          request.status === 'RESERVED' ||
          Boolean(
            request.deferredPaymentState &&
            request.deferredPaymentState !== 'PAID',
          ) ||
          isFreeCancellationWindow(
            hold.confirmationStartedAt,
            hold.authorizedAt,
          ),
      ).retained;
      const fee =
        hold.policyVersion === 'delayed-cancellation-v2'
          ? newFee
          : hold.amount
              .mul(
                heldCancellationRate(
                  hold,
                  Boolean(request.assignedDriverId) &&
                    request.status !== 'RESERVED',
                ),
              )
              .toDecimalPlaces(2);
      return {
        canCancelCollectedTrip: true,
        reason: null,
        refundPreview: {
          currency: hold.currency,
          refundedAmount: 0,
          retainedAmount: Number(fee),
          releasedAmount: hold.authorizedAt ? Number(hold.amount.sub(fee)) : 0,
          nothingCharged: fee.isZero(),
        },
        action: 'CANCEL_COLLECTED_TRIP' as const,
      };
    }

    if (!PRE_PICKUP_CANCELABLE_REQUEST_STATUSES.has(request.status)) {
      return {
        canCancelCollectedTrip: false,
        reason:
          'Trip cancellation is not available for the current request state.',
        refundPreview: null,
        action: 'NONE',
      };
    }

    if (
      request.paymentSettlement &&
      request.paymentHold &&
      CANCELLABLE_COLLECTED_PAYMENT_STATUSES.has(request.paymentHold.status)
    ) {
      const collectedAmount = request.paymentSettlement.collectedAmount;
      const newRefund = customerCancellationAmounts(
        collectedAmount,
        request.paymentHold.customerPlatformFeeAmount,
        request.scheduledPickupAt,
        request.isImmediate,
        Date.now(),
        !request.assignedDriverId,
      ).refund;
      const refunded =
        request.paymentHold.policyVersion === 'immediate-cancellation-v2'
          ? newRefund
          : collectedAmount
              .mul(
                new Prisma.Decimal(1).sub(
                  cancellationFeeRate(request.paymentHold.capturedAt),
                ),
              )
              .toDecimalPlaces(2);
      const refundedAmount = Number(refunded);
      const retainedAmount = Number(
        collectedAmount.sub(refunded).toDecimalPlaces(2),
      );

      return {
        canCancelCollectedTrip: true,
        reason: null,
        refundPreview: {
          currency: request.paymentSettlement.currency,
          refundedAmount,
          retainedAmount,
        },
        action: 'CANCEL_COLLECTED_TRIP',
      };
    }

    const canCancelPaymentHold = Boolean(
      request.paymentHold &&
      !request.paymentSettlement &&
      CANCELLABLE_COLLECTED_PAYMENT_STATUSES.has(request.paymentHold.status),
    );

    return {
      canCancelCollectedTrip: false,
      reason:
        'Trip cancellation is unavailable because payment has not been collected yet.',
      refundPreview: null,
      action: canCancelPaymentHold ? 'CANCEL_PAYMENT_HOLD' : 'NONE',
    };
  }

  private toCustomerHomeRequestSummary(
    request: CustomerHomeRequestSource,
    includeCreatedAt: boolean,
  ): CustomerHomeRequestSummaryDto {
    return {
      id: request.id,
      serviceName: request.service.nameEn ?? null,
      serviceKey: request.service.key,
      status: request.status,
      statusLabel: STATUS_LABELS[request.status] ?? request.status,
      pickupAddress: request.pickupAddress,
      dropoffAddress: request.dropoffAddress,
      scheduledDeliveryAt: request.scheduledDeliveryAt?.toISOString() ?? null,
      scheduledPickupAt: request.scheduledPickupAt
        ? request.scheduledPickupAt.toISOString()
        : null,
      submittedAt: request.submittedAt
        ? request.submittedAt.toISOString()
        : null,
      createdAt: includeCreatedAt ? request.createdAt.toISOString() : undefined,
    };
  }

  private toAcceptedOfferResponse(
    offer: AcceptedOfferSource,
    payment: PaymentSummaryDto,
  ): AcceptedOfferResponseDto {
    return {
      id: offer.id,
      requestId: offer.requestId,
      driverId: offer.driverId,
      price: payment.amount,
      customerPlatformFeeAmount: payment.customerPlatformFeeAmount,
      currency: offer.currency,
      estimatedPickupAt: offer.estimatedPickupAt
        ? offer.estimatedPickupAt.toISOString()
        : null,
      estimatedDeliveryAt: offer.estimatedDeliveryAt
        ? offer.estimatedDeliveryAt.toISOString()
        : null,
      estimatedDurationMinutes: offer.estimatedDurationMinutes,
      message: null,
      status: offer.status,
      acceptedAt: offer.acceptedAt ? offer.acceptedAt.toISOString() : null,
      createdAt: offer.createdAt.toISOString(),
    };
  }

  private toPaymentSummaryResponse(
    hold: ConfirmationFields & {
      id: string;
      requestId: string;
      acceptedOfferId: string;
      customerId: string;
      driverId: string;
      amount: Prisma.Decimal;
      customerPlatformFeeAmount: Prisma.Decimal;
      currency: string;
      paymentMethod: PaymentMethod;
      provider: Prisma.JsonValue | string;
      status: PaymentStatus;
      stripePaymentIntentId: string | null;
      stripeClientSecret: string | null;
      stripeChargeId: string | null;
      createdAt: Date;
      updatedAt: Date;
    },
  ): PaymentSummaryDto {
    return {
      id: hold.id,
      requestId: hold.requestId,
      acceptedOfferId: hold.acceptedOfferId,
      customerId: hold.customerId,
      driverId: hold.driverId,
      amount: Number(hold.amount),
      customerPlatformFeeAmount: Number(hold.customerPlatformFeeAmount),
      confirmation: confirmationSummary(hold),
      policy: paymentPolicy(
        Boolean(hold.confirmationStartedAt),
        hold.policyVersion,
      ),
      heldAmount: hold.confirmationStartedAt
        ? hold.status === 'PAYMENT_HELD'
          ? Number(hold.amount)
          : 0
        : ACTIVE_PAYMENT_HOLD_STATUSES.has(hold.status)
          ? Number(hold.amount)
          : 0,
      capturedAmount:
        hold.status === PaymentStatus.PAYMENT_CAPTURED
          ? Number(hold.amount)
          : 0,
      currency: hold.currency,
      paymentMethod: hold.paymentMethod,
      provider: hold.provider as PaymentSummaryDto['provider'],
      status: hold.status,
      stripeMode:
        hold.provider === 'STRIPE'
          ? this.paymentsService.getStripeMode()
          : null,
      stripePaymentIntentId: hold.stripePaymentIntentId,
      stripeClientSecret: hold.stripeClientSecret,
      stripeChargeId: hold.stripeChargeId,
      createdAt: hold.createdAt.toISOString(),
      updatedAt: hold.updatedAt.toISOString(),
    };
  }

  private toCustomerRequestOfferSummary(
    offer: CustomerRequestOfferSource,
    detailsAvailable = false,
    payment?: CustomerPaymentPrice | null,
  ): CustomerRequestOfferSummaryDto {
    const driverName =
      `${offer.driver.firstName ?? ''} ${offer.driver.lastName ?? ''}`.trim() ||
      'Driver';
    const driverVehiclePhoto =
      offer.driver.vehicles[0]?.documents[0]?.url ??
      offer.driver.profilePhotoUrl ??
      null;
    const driverRating =
      offer.driver.averageRating !== null
        ? Number(offer.driver.averageRating)
        : null;
    const estimatedPickupAt = offer.estimatedPickupAt
      ? offer.estimatedPickupAt.toISOString()
      : null;

    return {
      id: offer.id,
      offerId: offer.id,
      requestId: offer.requestId,
      driverId: offer.driverId,
      driverType:
        offer.driver.driverType === 'COMPANY' ? 'COMPANY' : 'PERSONAL',
      driverName: detailsAvailable ? driverName : null,
      driverVehiclePhoto: detailsAvailable ? driverVehiclePhoto : null,
      driverRating,
      ...customerOfferPrice(offer.price, payment),
      proposedPrice: customerOfferPrice(offer.price, payment).price,
      currency: offer.currency,
      estimatedPickupAt,
      estimatedArrivalTime: estimatedPickupAt,
      estimatedDeliveryAt: offer.estimatedDeliveryAt
        ? offer.estimatedDeliveryAt.toISOString()
        : null,
      estimatedDurationMinutes: offer.estimatedDurationMinutes,
      message: detailsAvailable ? offer.message : null,
      status: offer.status,
      offerStatus: offer.status,
      createdAt: offer.createdAt.toISOString(),
      acceptedAt: offer.acceptedAt ? offer.acceptedAt.toISOString() : null,
    };
  }

  private async dispatchSubmittedRequestToEligibleDrivers(
    request: TransportRequestResponseSource & {
      service: {
        id: string;
        key: ServiceKey;
        nameEn: string;
        nameAr: string;
        icon: string | null;
      } | null;
    },
    refreshAlerts = false,
    db: Prisma.TransactionClient = this.prisma,
    pendingEvents?: (() => void)[],
  ): Promise<DispatchResult> {
    if (!request.service) {
      return {
        summary: {
          eligibleDriversCount: 0,
          connectedDriversCount: 0,
          alertsCreatedCount: 0,
          broadcastedAt: new Date().toISOString(),
          noConnectedDriversAvailable: true,
        },
        driverNotifications: [],
      };
    }

    const eligibleDrivers = await db.driverProfile.findMany({
      where: {
        status: DriverStatus.APPROVED,
        isProfileCompleted: true,
        ...(shouldDeferTransportPayment(
          request.service?.key ?? '',
          request.scheduledPickupAt,
          request.scheduleTimeZone ?? null,
        )
          ? {}
          : { availability: { is: { isOnline: true } } }),
        vehicles: {
          some: APPROVED_MATCHING_VEHICLE_WHERE,
        },
      },
      select: {
        id: true,
        userId: true,
        driverType: true,
        firstName: true,
        lastName: true,
        status: true,
        isProfileCompleted: true,
        availability: { select: MATCHING_AVAILABILITY_SELECT },
        vehicles: {
          where: APPROVED_MATCHING_VEHICLE_WHERE,
          select: {
            vehicleType: true,
            capacityKg: true,
            lengthCm: true,
            widthCm: true,
            heightCm: true,
            dimensionsAreStandard: true,
            allowedCargoTypes: true,
            workingSchedule: true,
          },
        },
      },
    });

    const rejectionCounts: Record<string, number> = {};
    const notificationDistances = new Map<string, number>();
    const filteredDrivers = eligibleDrivers.filter((driver) => {
      if (this.isEligibleForRealtimeDispatch(request, driver)) return true;
      const reason = requestIneligibilityReason(
        request,
        driver.availability,
        driver.vehicles,
      );
      const savedDistance = savedCoverageNotificationDistance(
        request,
        driver.availability,
        driver.vehicles,
      );
      if (savedDistance !== null) {
        notificationDistances.set(driver.id, savedDistance);
        return true;
      }
      if (reason) rejectionCounts[reason] = (rejectionCounts[reason] ?? 0) + 1;
      return false;
    });
    if (filteredDrivers.length === 0) {
      this.logger.warn(
        `Request ${request.id} matched no drivers: ${JSON.stringify({ candidates: eligibleDrivers.length, reasons: rejectionCounts })}`,
      );
    }
    const driverNotifications: DispatchResult['driverNotifications'] = [];

    const existingAlerts = await db.driverRequestAlert.findMany({
      where: {
        requestId: request.id,
        driverId: { in: filteredDrivers.map((driver) => driver.id) },
      },
      select: {
        id: true,
        driverId: true,
        status: true,
        createdAt: true,
      },
    });
    const existingAlertByDriverId = new Map(
      existingAlerts.map((alert) => [alert.driverId, alert]),
    );

    let alertsCreatedCount = 0;
    let connectedDriversCount = 0;
    const broadcastedAt = new Date().toISOString();

    for (const driver of filteredDrivers) {
      const existingAlert = existingAlertByDriverId.get(driver.id);
      const alert =
        (existingAlert && refreshAlerts
          ? await db.driverRequestAlert.update({
              where: { id: existingAlert.id },
              data: {
                status: DriverRequestAlertStatus.NEW,
                acceptedAt: null,
                seenAt: null,
                ignoredAt: null,
                createdAt: new Date(),
              },
              select: {
                id: true,
                driverId: true,
                status: true,
                createdAt: true,
              },
            })
          : existingAlert) ??
        (await db.driverRequestAlert.create({
          data: {
            requestId: request.id,
            driverId: driver.id,
            status: DriverRequestAlertStatus.NEW,
          },
          select: {
            id: true,
            driverId: true,
            status: true,
            createdAt: true,
          },
        }));

      if (!existingAlert) {
        alertsCreatedCount += 1;
      }

      const distanceKm =
        notificationDistances.get(driver.id) ??
        (driver.availability
          ? coverageDistance(request, driver.availability)
          : null);

      driverNotifications.push({
        userId: driver.userId,
        requestId: request.id,
        serviceType: request.service.nameEn,
        distanceKm,
      });

      const roomConnections = this.tripsGateway.getDriverConnectionCount(
        driver.id,
      );
      if (roomConnections > 0) {
        connectedDriversCount += 1;
        const emit = () =>
          this.tripsGateway.emitRequestNew(
            driver.id,
            this.toDriverRequestAlertSummaryPayload(request, alert, distanceKm),
          );
        if (pendingEvents) pendingEvents.push(emit);
        else emit();
      }
    }

    return {
      summary: {
        eligibleDriversCount: filteredDrivers.length,
        connectedDriversCount,
        alertsCreatedCount,
        broadcastedAt,
        noConnectedDriversAvailable: connectedDriversCount === 0,
      },
      driverNotifications,
    };
  }

  private isEligibleForRealtimeDispatch(
    request: TransportRequestResponseSource & {
      service: { key: ServiceKey } | null;
    },
    driver: EligibleDriverDispatchCandidate,
  ): boolean {
    return isEligibleRequest(request, driver.availability, driver.vehicles);
  }

  private toDriverRequestAlertSummaryPayload(
    request: TransportRequestResponseSource & {
      service: {
        id: string;
        key: ServiceKey;
        nameEn: string;
        nameAr: string;
        icon: string | null;
      } | null;
    },
    alert: {
      id: string;
      status: DriverRequestAlertStatus;
      createdAt: Date;
    },
    distanceKm: number | null,
  ): DriverRequestAlertSummaryPayload {
    return {
      customerName: request.customer?.name?.trim() || 'Customer',
      alertId: alert.id,
      requestId: request.id,
      alertStatus: alert.status,
      requestStatus: request.status,
      service: request.service
        ? {
            id: request.service.id,
            key: request.service.key,
            nameEn: request.service.nameEn,
            nameAr: request.service.nameAr,
            icon: request.service.icon ?? null,
          }
        : null,
      pickup: {
        latitude: request.pickupLatitude,
        longitude: request.pickupLongitude,
        address: request.pickupAddress,
      },
      dropoff: {
        latitude: request.dropoffLatitude,
        longitude: request.dropoffLongitude,
        address: request.dropoffAddress,
      },
      schedule: {
        isImmediate: request.isImmediate,
        scheduledDeliveryAt: request.scheduledDeliveryAt?.toISOString() ?? null,
        scheduledPickupAt: request.scheduledPickupAt
          ? request.scheduledPickupAt.toISOString()
          : null,
      },
      item: {
        title: request.itemTitle,
        type: request.itemType,
        description: request.itemDescription,
      },
      vehicleDetails: {
        vin: request.vehicleVin,
        brand: request.vehicleBrand,
        model: request.vehicleModel,
        series: request.vehicleSeries,
        variant: request.vehicleVariant,
        manufactureYear: request.vehicleManufactureYear,
        estimatedWeightKg: request.vehicleEstimatedWeightKg,
        bodyType: request.vehicleBodyType,
        condition: request.vehicleCondition,
        conditionNotes: request.vehicleConditionNotes,
        mobility: request.vehicleMobility ?? null,
        issues: request.vehicleIssues ?? [],
        transmission: request.vehicleTransmission ?? null,
      },
      distanceKm,
      requestCreatedAt: request.createdAt.toISOString(),
      createdAt: alert.createdAt.toISOString(),
      submittedAt: request.submittedAt
        ? request.submittedAt.toISOString()
        : null,
    };
  }
}
