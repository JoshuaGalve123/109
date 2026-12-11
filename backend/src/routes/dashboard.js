const router = require('express').Router();
const { requireAdmin } = require('../middleware/auth');
const controller = require('../controllers/dashboardController');

router.get('/', controller.overview);
router.get('/reports', controller.reports);
router.get('/settings', controller.getSettings);
router.patch('/settings', requireAdmin, controller.updateSettings);

module.exports = router;
