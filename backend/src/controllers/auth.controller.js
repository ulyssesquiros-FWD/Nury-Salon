const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { sequelize, User, BusinessSetting } = require('../models');
const { AppError } = require('../middleware/error.middleware');
const { logActivity } = require('../services/audit.service');

const BCRYPT_ROUNDS = 12;

function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

function sanitizeUser(user) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
  };
}

async function ensureDefaultSettings(transaction = null) {
  let settings = await BusinessSetting.findOne({ transaction });
  if (!settings) {
    settings = await BusinessSetting.create(
      {
        businessName: "Nury's Salon",
        currency: 'CRC',
        timezone: 'America/Costa_Rica',
        businessHours: { open: '08:00', close: '18:00' },
        workingDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
        reminderDays: [1, 3, 7],
        reminderRepeatDays: 7,
        whatsappEnabled: false,
        onboardingCompleted: false,
      },
      { transaction }
    );
  }
  return settings;
}

async function setupStatus(req, res, next) {
  try {
    const userCount = await User.count();
    const settings = await BusinessSetting.findOne();

    res.json({
      ok: true,
      hasAdmin: userCount > 0,
      onboardingCompleted: settings ? Boolean(settings.onboardingCompleted) : false,
      businessName: settings ? settings.businessName : "Nury's Salon",
    });
  } catch (err) {
    next(err);
  }
}

async function registerAdmin(req, res, next) {
  try {
    const { fullName, email, password } = req.body;
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const result = await sequelize.transaction(async (t) => {
      const existingUsers = await User.count({ transaction: t, lock: t.LOCK.UPDATE });
      if (existingUsers > 0) {
        throw new AppError(
          'Ya existe una cuenta administradora configurada. Inicia sesión con tu cuenta.',
          403
        );
      }

      const user = await User.create(
        {
          fullName,
          email,
          passwordHash,
          role: 'admin',
          isActive: true,
          lastLoginAt: new Date(),
        },
        { transaction: t }
      );

      const settings = await ensureDefaultSettings(t);

      await logActivity({
        userId: user.id,
        action: 'ADMIN_REGISTERED',
        entityType: 'users',
        entityId: user.id,
        description: `Se creó la cuenta administradora inicial (${user.email}).`,
        ipAddress: req.ip,
        transaction: t,
      });

      return { user, settings };
    });

    const token = signToken(result.user);

    res.status(201).json({
      ok: true,
      message: 'Cuenta administradora creada correctamente.',
      token,
      user: sanitizeUser(result.user),
      settings: result.settings,
    });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.scope('withPassword').findOne({ where: { email } });

    if (!user || !user.isActive) {
      throw new AppError('Correo o contraseña incorrectos.', 401);
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      throw new AppError('Correo o contraseña incorrectos.', 401);
    }

    await user.update({ lastLoginAt: new Date() });
    const settings = await ensureDefaultSettings();

    await logActivity({
      userId: user.id,
      action: 'USER_LOGIN',
      entityType: 'users',
      entityId: user.id,
      description: `Inicio de sesión exitoso (${user.email}).`,
      ipAddress: req.ip,
    });

    const token = signToken(user);

    res.json({
      ok: true,
      message: `Bienvenida de nuevo, ${user.fullName}.`,
      token,
      user: sanitizeUser(user),
      settings,
    });
  } catch (err) {
    next(err);
  }
}

async function me(req, res, next) {
  try {
    const settings = await ensureDefaultSettings();
    res.json({
      ok: true,
      user: sanitizeUser(req.user),
      settings,
    });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    await logActivity({
      userId: req.user.id,
      action: 'USER_LOGOUT',
      entityType: 'users',
      entityId: req.user.id,
      description: `Cierre de sesión (${req.user.email}).`,
      ipAddress: req.ip,
    });

    res.json({
      ok: true,
      message: 'Sesión cerrada correctamente.',
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  setupStatus,
  registerAdmin,
  login,
  me,
  logout,
};
