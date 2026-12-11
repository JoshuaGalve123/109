const router = require('express').Router();
const { requireAdmin } = require('../middleware/auth');
const controller = require('../controllers/serviceController');

router.get('/', controller.list);
router.post('/', requireAdmin, controller.create);
router.patch('/:id', requireAdmin, controller.update);

module.exports = router;
