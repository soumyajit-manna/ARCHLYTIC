import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required.'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters.'],
      maxlength: [80, 'Name cannot exceed 80 characters.'],
    },
    email: {
      type: String,
      required: [true, 'Email is required.'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: [254, 'Email cannot exceed 254 characters.'],
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address.'],
    },
    password: {
      type: String,
      required: [true, 'Password is required.'],
      minlength: [8, 'Password must be at least 8 characters.'],
      validate: {
        validator(password) {
          return (
            Buffer.byteLength(password, 'utf8') <= 72 &&
            /[a-z]/.test(password) &&
            /[A-Z]/.test(password) &&
            /\d/.test(password)
          );
        },
        message: 'Password must be 8-72 bytes with uppercase, lowercase, and numeric characters.',
      },
      select: false,
    },
    avatar: {
      type: String,
      trim: true,
      maxlength: [2048, 'Avatar URL cannot exceed 2048 characters.'],
    },
    sessionVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
    registrationRequestId: {
      type: String,
      maxlength: 100,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_document, result) {
        delete result.password;
        delete result.__v;
        return result;
      },
    },
  },
);

userSchema.index(
  { registrationRequestId: 1 },
  {
    unique: true,
    partialFilterExpression: { registrationRequestId: { $type: 'string' } },
  },
);

userSchema.pre('save', async function hashPassword() {
  if (this.isModified('password')) {
    this.password = await bcrypt.hash(this.password, 12);
  }
});

userSchema.methods.comparePassword = function comparePassword(password) {
  return bcrypt.compare(password, this.password);
};

const User = mongoose.model('User', userSchema);

export default User;
