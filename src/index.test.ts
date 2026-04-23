import {
  TypedError,
  createErrorType,
  createGuard,
  ErrorRegistry,
  type TypedErrorClass,
  type ErrorInstanceOptions,
  type SerializedError,
  type ErrorTypeOptions,
} from './index';

// ---------------------------------------------------------------------------
// Test error definitions
// ---------------------------------------------------------------------------

interface NotFoundContext {
  resource: string;
  id?: string | number;
}

const NotFoundError = createErrorType<NotFoundContext>({
  name: 'NotFoundError',
  code: 'NOT_FOUND',
  defaultMessage: 'Resource not found',
});

const AuthError = createErrorType<{ reason: string }>({
  name: 'AuthError',
  code: 'AUTH_FAILED',
});

const ParseError = createErrorType<{ input: string }>({
  name: 'ParseError',
  code: 'PARSE_ERROR',
});

// ---------------------------------------------------------------------------
// TypedError base
// ---------------------------------------------------------------------------

describe('TypedError', () => {
  it('sets name, message, code, context, and cause', () => {
    const cause = new Error('root cause');
    const err = new TypedError('test', { context: { foo: 1 }, cause }, 'TEST');
    expect(err.name).toBe('TypedError');
    expect(err.message).toBe('test');
    expect(err.code).toBe('TEST');
    expect(err.context).toEqual({ foo: 1 });
    expect(err.cause).toBe(cause);
  });

  it('defaults code to UNKNOWN', () => {
    const err = new TypedError('msg');
    expect(err.code).toBe('UNKNOWN');
  });

  it('defaults context and cause to undefined', () => {
    const err = new TypedError('msg');
    expect(err.context).toBeUndefined();
    expect(err.cause).toBeUndefined();
  });

  it('is an instance of Error', () => {
    const err = new TypedError('msg');
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(TypedError);
  });

  it('toJSON returns full serialized form', () => {
    const cause = new Error('root');
    const err = new TypedError('test', { context: { a: 1 }, cause }, 'CODE');
    const json = err.toJSON();
    expect(json.name).toBe('TypedError');
    expect(json.message).toBe('test');
    expect(json.code).toBe('CODE');
    expect(json.context).toEqual({ a: 1 });
    expect(json.stack).toBeDefined();
    expect(json.cause).toEqual({
      name: 'Error',
      message: 'root',
      stack: cause.stack,
    });
  });

  it('toJSON handles nested TypedError cause', () => {
    const inner = new NotFoundError('inner', { context: { resource: 'User' } });
    const outer = new TypedError('outer', { cause: inner }, 'OUTER');
    const json = outer.toJSON();
    expect(json.cause).toEqual(inner.toJSON());
  });

  it('toJSON handles non-Error cause', () => {
    const err = new TypedError('msg', { cause: 'string cause' }, 'CODE');
    expect(err.toJSON().cause).toBe('string cause');
  });

  it('toString includes code', () => {
    const err = new TypedError('msg', {}, 'MY_CODE');
    expect(err.toString()).toBe('[MY_CODE] msg');
  });
});

// ---------------------------------------------------------------------------
// createErrorType factory
// ---------------------------------------------------------------------------

describe('createErrorType', () => {
  it('creates an error class with the correct name', () => {
    expect(NotFoundError.name).toBe('NotFoundError');
  });

  it('creates instances that are instanceof TypedError and Error', () => {
    const err = new NotFoundError('User 123 not found');
    expect(err).toBeInstanceOf(TypedError);
    expect(err).toBeInstanceOf(Error);
  });

  it('uses the provided message', () => {
    const err = new NotFoundError('Custom message');
    expect(err.message).toBe('Custom message');
  });

  it('falls back to defaultMessage when no message is provided', () => {
    const err = new NotFoundError();
    expect(err.message).toBe('Resource not found');
  });

  it('falls back to code when no message and no defaultMessage', () => {
    const err = new AuthError();
    expect(err.message).toBe('AUTH_FAILED');
  });

  it('sets the code from options', () => {
    const err = new NotFoundError('msg');
    expect(err.code).toBe('NOT_FOUND');
  });

  it('passes context through', () => {
    const err = new NotFoundError('msg', {
      context: { resource: 'User', id: 42 },
    });
    expect(err.context).toEqual({ resource: 'User', id: 42 });
  });

  it('passes cause through', () => {
    const cause = new Error('db down');
    const err = new NotFoundError('msg', { cause });
    expect(err.cause).toBe(cause);
  });

  it('sets constructor name correctly for stack traces', () => {
    const err = new NotFoundError('msg');
    expect(err.name).toBe('NotFoundError');
  });

  it('has a static is() type guard that returns true for matching instances', () => {
    const err = new NotFoundError('msg');
    expect(NotFoundError.is(err)).toBe(true);
  });

  it('static is() returns false for other errors', () => {
    const err = new AuthError('msg');
    expect(NotFoundError.is(err)).toBe(false);
  });

  it('static is() returns false for non-errors', () => {
    expect(NotFoundError.is(null)).toBe(false);
    expect(NotFoundError.is(undefined)).toBe(false);
    expect(NotFoundError.is('string')).toBe(false);
    expect(NotFoundError.is({})).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// createGuard
// ---------------------------------------------------------------------------

describe('createGuard', () => {
  it('returns true for matching error instances', () => {
    const isNotFound = createGuard(NotFoundError);
    const err = new NotFoundError('msg');
    expect(isNotFound(err)).toBe(true);
  });

  it('returns false for non-matching errors', () => {
    const isNotFound = createGuard(NotFoundError);
    const err = new AuthError('msg');
    expect(isNotFound(err)).toBe(false);
  });

  it('returns false for non-errors', () => {
    const isNotFound = createGuard(NotFoundError);
    expect(isNotFound(null)).toBe(false);
  });

  it('narrows the type correctly', () => {
    const isNotFound = createGuard(NotFoundError);
    const err: unknown = new NotFoundError('msg', {
      context: { resource: 'Post' },
    });
    if (isNotFound(err)) {
      expect(err.context?.resource).toBe('Post');
      expect(err.code).toBe('NOT_FOUND');
    } else {
      fail('Expected guard to match');
    }
  });
});

// ---------------------------------------------------------------------------
// ErrorRegistry
// ---------------------------------------------------------------------------

describe('ErrorRegistry', () => {
  let registry: ErrorRegistry;

  beforeEach(() => {
    registry = new ErrorRegistry();
  });

  it('starts empty', () => {
    expect(registry.size).toBe(0);
    expect(registry.codes).toEqual([]);
  });

  it('registers error types', () => {
    registry.register(NotFoundError);
    registry.register(AuthError);
    expect(registry.size).toBe(2);
    expect(registry.codes).toContain('NOT_FOUND');
    expect(registry.codes).toContain('AUTH_FAILED');
  });

  it('unregisters error types', () => {
    registry.register(NotFoundError);
    expect(registry.unregister('NOT_FOUND')).toBe(true);
    expect(registry.size).toBe(0);
  });

  it('unregister returns false for unknown codes', () => {
    expect(registry.unregister('NONEXISTENT')).toBe(false);
  });

  it('identify returns the error if it matches a registered type', () => {
    registry.register(NotFoundError);
    const err = new NotFoundError('msg', { context: { resource: 'User' } });
    const result = registry.identify(err);
    expect(result).toBe(err);
  });

  it('identify returns null for non-TypedError values', () => {
    registry.register(NotFoundError);
    expect(registry.identify(new Error('plain'))).toBeNull();
    expect(registry.identify(null)).toBeNull();
    expect(registry.identify('string')).toBeNull();
  });

  it('identify returns null when the error code is not registered', () => {
    registry.register(NotFoundError);
    const err = new AuthError('msg');
    expect(registry.identify(err)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Integration: catch & identify
// ---------------------------------------------------------------------------

describe('integration: catch, chain, identify', () => {
  it('supports full error chaining and identification', () => {
    const registry = new ErrorRegistry();
    registry.register(ParseError);
    registry.register(NotFoundError);

    try {
      try {
        JSON.parse('{invalid}');
      } catch (syntaxErr) {
        throw new ParseError('Failed to parse config', {
          context: { input: '{invalid}' },
          cause: syntaxErr,
        });
      }
    } catch (err) {
      const typed = registry.identify(err);
      expect(typed).not.toBeNull();
      expect(typed!.code).toBe('PARSE_ERROR');
      expect(typed!.context).toEqual({ input: '{invalid}' });
      expect(typed!.cause).toBeDefined();
      expect(typed!.toJSON().cause).toHaveProperty('message');
    }
  });
});

// ---------------------------------------------------------------------------
// Type exports (compile-time verification via usage)
// ---------------------------------------------------------------------------

it('exports all public types', () => {
  // These are just compile-time checks; runtime values don't matter
  const _opts: ErrorTypeOptions<{ x: number }> = {
    name: 'Test',
    code: 'TEST',
    defaultMessage: 'test',
  };
  const _inst: ErrorInstanceOptions<{ x: number }> = {
    context: { x: 1 },
    cause: new Error('inner'),
  };
  const _ser: SerializedError<{ x: number }> = {
    name: 'Test',
    message: 'test',
    code: 'TEST',
    context: { x: 1 },
    stack: 'stack',
    cause: null,
  };

  // TypedErrorClass type
  const _cls: TypedErrorClass<{ x: number }> = createErrorType(_opts);

  expect(true).toBe(true);
});
