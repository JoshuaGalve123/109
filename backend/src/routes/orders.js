const router = require('express').Router();
const controller = require('../controllers/orderController');

router.get('/', controller.list);
router.post('/', controller.create);
router.get('/:id', controller.getById);
router.patch('/:id/status', controller.updateStatus);
router.post('/:id/payments', controller.recordPayment);
router.post('/:id/notify-ready', controller.notifyReady);

module.exports = router;
