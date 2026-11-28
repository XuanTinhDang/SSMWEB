const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../config/appConfig');

// Bearer token of POST /api/auth/login: { userName, fullName, employeeNo, groupUser, source, plantId, plantName }.
// req.ctx = { plantId, user }: the factory whose database every repository call uses.
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ success: false, error: 'Chưa đăng nhập' });
  jwt.verify(token, jwtSecret, (err, user) => {
    if (err || !user?.plantId) return res.status(401).json({ success: false, error: 'Phiên đăng nhập đã hết hạn, hãy đăng nhập lại' });
    req.user = user;
    req.ctx = { plantId: user.plantId, user };
    next();
  });
}

module.exports = { authenticate };
