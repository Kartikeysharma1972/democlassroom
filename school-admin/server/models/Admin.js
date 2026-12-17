const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const adminSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  school: { type: String, required: true, trim: true },
  role: {
    type: String,
    // The first three are what accounts were created with before the two
    // jobs were named properly; lib/roles.js maps them onto the new pair.
    enum: ['principal', 'vice_principal', 'coordinator', 'super_admin', 'account_manager'],
    default: 'super_admin',
  },
  createdAt: { type: Date, default: Date.now },
});

adminSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

adminSchema.methods.comparePassword = function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('Admin', adminSchema, 'admins');
