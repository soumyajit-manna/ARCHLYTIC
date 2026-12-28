import HttpError from '../utils/HttpError.js';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

export function createAccountRegistrationService(UserModel) {
  async function findByRequestId(requestId) {
    return UserModel.findOne({ registrationRequestId: requestId })
      .select('+password +registrationRequestId');
  }

  async function resolveReplay(user, { email, password }) {
    if (
      !user ||
      user.email !== email ||
      !(await user.comparePassword(password))
    ) {
      throw new HttpError(409, 'An account with this email already exists.');
    }
    return user;
  }

  return async function createAccount({ name, email, password, requestId }) {
    const validRequestId = REQUEST_ID_PATTERN.test(requestId || '');
    await UserModel.init();

    if (validRequestId) {
      const previousRequest = await findByRequestId(requestId);
      if (previousRequest) {
        return resolveReplay(previousRequest, { email, password });
      }
    }

    if (await UserModel.exists({ email })) {
      throw new HttpError(409, 'An account with this email already exists.');
    }

    try {
      return await UserModel.create({
        name,
        email,
        password,
        ...(validRequestId ? { registrationRequestId: requestId } : {}),
      });
    } catch (error) {
      if (error.code !== 11000 || !validRequestId) {
        throw error;
      }

      const createdByRequest = await findByRequestId(requestId);
      if (!createdByRequest) {
        throw error;
      }
      return resolveReplay(createdByRequest, { email, password });
    }
  };
}
