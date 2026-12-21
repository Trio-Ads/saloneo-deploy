import { Router } from 'express';
import { body } from 'express-validator';
import * as publicController from '../controllers/public.controller';
import { getPublicReviews } from '../controllers/review.controller';
import * as directoryController from '../controllers/directory.controller';
import * as blogController from '../controllers/blog.controller';
import rateLimit from 'express-rate-limit';
import { confirmDeposit, retryDeposit } from '../controllers/deposit.controller';

const router = Router();

// Saloneo directory (/salons): listed salons, filter facets, one salon's card
router.get('/directory', directoryController.listDirectory);
router.get('/directory/facets', directoryController.directoryFacets);
router.get('/directory/salon/:slug', directoryController.directoryCard);

// Blog: published posts in one language (?lng=), one post
router.get('/blog', blogController.listPublic);
router.get('/blog/:slug', blogController.getPublic);

// Get salon info by slug
router.get('/salon/:slug', publicController.getSalonBySlug);

// Get services by slug
router.get('/services/:slug', publicController.getServicesBySlug);

// Get team by slug
router.get('/team/:slug', publicController.getTeamBySlug);

// Bookable days and times (availability engine; no client data)
router.get('/availability/:slug', publicController.getAvailability);

// Search appointments by client info
router.get('/appointments/search/:slug', publicController.searchAppointmentsByClient);

// Create public appointment with client management
router.post(
  '/appointments/:slug',
  [
    body('serviceId').notEmpty().trim(),
    body('stylistId').optional({ values: 'falsy' }).isString().trim(), // empty = peu importe
    body('date').notEmpty().isISO8601(),
    body('startTime').notEmpty().matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/),
    body('clientData.firstName').notEmpty().trim(),
    body('clientData.lastName').notEmpty().trim(),
    body('clientData.phone').notEmpty().trim(),
    body('clientData.email').optional({ values: 'falsy' }).isEmail().normalizeEmail(),
    body('clientData.birthDate').optional({ values: 'falsy' }).isISO8601(),
    body('clientData.address').optional().trim(),
    body('notes').optional({ values: 'falsy' }).trim().isLength({ max: 500 }),
  ],
  publicController.createPublicBooking
);

// Get salon info by public token (legacy)
router.get('/salon-token/:token', publicController.getSalonInfo);

// Get available services (legacy)
router.get('/salon-token/:token/services', publicController.getPublicServices);

// Get team members (legacy)
router.get('/salon-token/:token/team', publicController.getPublicTeamMembers);

// Get available slots (legacy)
router.get('/salon-token/:token/slots', publicController.getPublicAvailableSlots);

// Create appointment (legacy)
router.post(
  '/salon-token/:token/appointments',
  [
    body('serviceId').notEmpty().isMongoId(),
    body('teamMemberId').optional().isMongoId(),
    body('date').notEmpty().isISO8601(),
    body('startTime').notEmpty().matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/),
    body('clientInfo.firstName').notEmpty().trim(),
    body('clientInfo.lastName').notEmpty().trim(),
    body('clientInfo.phone').notEmpty().trim(),
    body('clientInfo.email').optional().isEmail().normalizeEmail(),
    body('notes').optional().trim().isLength({ max: 500 }),
  ],
  publicController.createPublicAppointment
);

// Get appointment by confirmation token
router.get('/appointments/:confirmationToken', publicController.getAppointmentByToken);

// Get appointment by modification token
router.get('/appointment/:token', publicController.getAppointmentByModificationToken);

// Modify appointment by modification token
router.patch(
  '/appointment/:token',
  [
    body('date').optional().isISO8601(),
    body('startTime').optional().matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/),
    body('stylistId').optional().isString().trim(),
    body('reason').optional().trim().isLength({ max: 500 }),
  ],
  publicController.modifyAppointmentByModificationToken
);

// Cancel appointment by modification token
router.post(
  '/appointment/:token/cancel',
  [body('reason').optional().trim().isLength({ max: 500 })],
  publicController.cancelAppointmentByModificationToken
);

// Cancel appointment
router.post(
  '/appointments/:confirmationToken/cancel',
  [
    body('reason').optional().trim().isLength({ max: 500 }),
  ],
  publicController.cancelPublicAppointment
);


// Online deposit: SATIM return page checks the payment (server-side) and may start a new attempt.
// Own limiter on top of the global one: these call the payment gateway.
const paymentLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false });
router.post('/deposits/:id/confirm', paymentLimiter, [body('slug').isString().trim().notEmpty()], confirmDeposit);
router.post('/deposits/:id/retry', paymentLimiter, [body('slug').isString().trim().notEmpty()], retryDeposit);

// Get public reviews by salon slug
router.get('/reviews/:slug', getPublicReviews);

export default router;
