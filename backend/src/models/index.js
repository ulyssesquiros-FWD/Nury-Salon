const sequelize = require('../config/sequelize');
const User = require('./User');
const BusinessSetting = require('./BusinessSetting');
const Client = require('./Client');
const ServiceCategory = require('./ServiceCategory');
const Service = require('./Service');
const Appointment = require('./Appointment');
const AppointmentService = require('./AppointmentService');
const ServiceTransaction = require('./ServiceTransaction');
const ServiceTransactionItem = require('./ServiceTransactionItem');
const Payment = require('./Payment');
const Supplier = require('./Supplier');
const Expense = require('./Expense');
const ExpenseItem = require('./ExpenseItem');
const PaymentReminder = require('./PaymentReminder');
const Notification = require('./Notification');
const ActivityLog = require('./ActivityLog');
const AiInteraction = require('./AiInteraction');
const JobExecution = require('./JobExecution');

if (!ServiceCategory.associations.services) {
  // Categorías <-> Servicios
  ServiceCategory.hasMany(Service, { foreignKey: 'categoryId', as: 'services' });
  Service.belongsTo(ServiceCategory, { foreignKey: 'categoryId', as: 'category' });

  // Clientas <-> Citas
  Client.hasMany(Appointment, { foreignKey: 'clientId', as: 'appointments' });
  Appointment.belongsTo(Client, { foreignKey: 'clientId', as: 'client' });

  // Citas <-> Servicios de la cita
  Appointment.hasMany(AppointmentService, { foreignKey: 'appointmentId', as: 'appointmentServices' });
  AppointmentService.belongsTo(Appointment, { foreignKey: 'appointmentId', as: 'appointment' });
  Service.hasMany(AppointmentService, { foreignKey: 'serviceId', as: 'appointmentServices' });
  AppointmentService.belongsTo(Service, { foreignKey: 'serviceId', as: 'service' });

  // Citas <-> Transacción de servicio (1 a 1 máximo para evitar duplicados de ingresos)
  Appointment.hasOne(ServiceTransaction, { foreignKey: 'appointmentId', as: 'transaction' });
  ServiceTransaction.belongsTo(Appointment, { foreignKey: 'appointmentId', as: 'appointment' });

  // Clientas <-> Transacciones y Pagos
  Client.hasMany(ServiceTransaction, { foreignKey: 'clientId', as: 'transactions' });
  ServiceTransaction.belongsTo(Client, { foreignKey: 'clientId', as: 'client' });

  ServiceTransaction.hasMany(ServiceTransactionItem, { foreignKey: 'transactionId', as: 'items' });
  ServiceTransactionItem.belongsTo(ServiceTransaction, { foreignKey: 'transactionId', as: 'transaction' });
  Service.hasMany(ServiceTransactionItem, { foreignKey: 'serviceId', as: 'transactionItems' });
  ServiceTransactionItem.belongsTo(Service, { foreignKey: 'serviceId', as: 'service' });

  ServiceTransaction.hasMany(Payment, { foreignKey: 'transactionId', as: 'payments' });
  Payment.belongsTo(ServiceTransaction, { foreignKey: 'transactionId', as: 'transaction' });
  Client.hasMany(Payment, { foreignKey: 'clientId', as: 'payments' });
  Payment.belongsTo(Client, { foreignKey: 'clientId', as: 'client' });

  // Proveedores <-> Gastos <-> Ítems de gasto
  Supplier.hasMany(Expense, { foreignKey: 'supplierId', as: 'expenses' });
  Expense.belongsTo(Supplier, { foreignKey: 'supplierId', as: 'supplier' });
  Expense.hasMany(ExpenseItem, { foreignKey: 'expenseId', as: 'items' });
  ExpenseItem.belongsTo(Expense, { foreignKey: 'expenseId', as: 'expense' });

  // Recordatorios de pago
  ServiceTransaction.hasMany(PaymentReminder, { foreignKey: 'transactionId', as: 'reminders' });
  PaymentReminder.belongsTo(ServiceTransaction, { foreignKey: 'transactionId', as: 'transaction' });
  Client.hasMany(PaymentReminder, { foreignKey: 'clientId', as: 'reminders' });
  PaymentReminder.belongsTo(Client, { foreignKey: 'clientId', as: 'client' });

  // Auditoría, Notificaciones e IA por usuaria
  User.hasMany(ActivityLog, { foreignKey: 'userId', as: 'activityLogs' });
  ActivityLog.belongsTo(User, { foreignKey: 'userId', as: 'user' });
  User.hasMany(Notification, { foreignKey: 'userId', as: 'notifications' });
  Notification.belongsTo(User, { foreignKey: 'userId', as: 'user' });
  User.hasMany(AiInteraction, { foreignKey: 'userId', as: 'aiInteractions' });
  AiInteraction.belongsTo(User, { foreignKey: 'userId', as: 'user' });
}

module.exports = {
  sequelize,
  User,
  BusinessSetting,
  Client,
  ServiceCategory,
  Service,
  Appointment,
  AppointmentService,
  ServiceTransaction,
  ServiceTransactionItem,
  Payment,
  Supplier,
  Expense,
  ExpenseItem,
  PaymentReminder,
  Notification,
  ActivityLog,
  AiInteraction,
  JobExecution,
};
