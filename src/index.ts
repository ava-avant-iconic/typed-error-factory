// typed-error-factory — Lightweight TypeScript factory for typed, structured errors

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Configuration for a new error type. */
export interface ErrorTypeOptions<TContext = Record<string, unknown>> {
  /** Class name used in stack traces and `name` property. */
  name: string;
  /** Machine-readable error code (e.g. "NOT_FOUND"). */
  code: string;
  /** Default message when none is provided. */
  defaultMessage?: string;
}

/** Serialized representation of a TypedError. */
export interface SerializedError<TContext = Record<string, unknown>> {
  name: string;
  message: string;
  code: string;
  context: TContext | undefined;
  stack: string | undefined;
  cause: unknown;
}

/** Options passed when constructing a specific error instance. */
export interface ErrorInstanceOptions<TContext = Record<string, unknown>> {
  /** Typed context data attached to this error. */
  context?: TContext;
  /** Underlying cause of this error (error chaining). */
  cause?: unknown;
}

// ---------------------------------------------------------------------------
// TypedError base class
// ---------------------------------------------------------------------------

/**
 * Base class for all errors created by the factory.
 * Extends the native Error class with code, context, cause, and serialization.
 */
export class TypedError<TContext = Record<string, unknown>> extends Error {
  /** Machine-readable error code. */
  public readonly code: string;
  /** Typed context data attached to this error. */
  public readonly context: TContext | undefined;
  /** The underlying cause of this error, if any. */
  public readonly cause: unknown;

  constructor(
    message: string,
    options: ErrorInstanceOptions<TContext> = {},
    code: string = 'UNKNOWN',
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.context = options.context;
    this.cause = options.cause ?? undefined;

    // Fix prototype chain for instanceof checks
    Object.setPrototypeOf(this, new.target.prototype);
  }

  /** Serialize this error (and its cause chain) to a JSON-safe plain object. */
  toJSON(): SerializedError<TContext> {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      context: this.context,
      stack: this.stack,
      cause: serializeCause(this.cause),
    };
  }

  /** Formatted string including the error code. */
  toString(): string {
    return `[${this.code}] ${this.message}`;
  }
}

// ---------------------------------------------------------------------------
// Helper: serialize a cause (handles nested TypedErrors and native Errors)
// ---------------------------------------------------------------------------

function serializeCause(cause: unknown): unknown {
  if (cause instanceof TypedError) {
    return cause.toJSON();
  }
  if (cause instanceof Error) {
    return {
      name: cause.name,
      message: cause.message,
      stack: cause.stack,
    };
  }
  return cause;
}

// ---------------------------------------------------------------------------
// Factory: createErrorType
// ---------------------------------------------------------------------------

/**
 * Create a new, strongly-typed Error class.
 *
 * @example
 * const NotFoundError = createErrorType<{ resource: string }>({
 *   name: 'NotFoundError',
 *   code: 'NOT_FOUND',
 * });
 *
 * throw new NotFoundError('User not found', { context: { resource: 'User' } });
 */
export function createErrorType<TContext = Record<string, unknown>>(
  options: ErrorTypeOptions<TContext>,
): TypedErrorClass<TContext> {
  const { name: className, code, defaultMessage } = options;

  // Dynamically named class for correct stack traces
  const ErrorClass = class extends TypedError<TContext> {
    constructor(
      message?: string,
      instanceOptions: ErrorInstanceOptions<TContext> = {},
    ) {
      super(message ?? defaultMessage ?? code, instanceOptions, code);
    }

    /** Type guard: check if an unknown value is an instance of this error. */
    static is(error: unknown): error is InstanceType<typeof ErrorClass> & TypedError<TContext> {
      return error instanceof ErrorClass;
    }
  };

  // Assign the dynamic name
  Object.defineProperty(ErrorClass, 'name', { value: className });

  return ErrorClass as TypedErrorClass<TContext>;
}

// ---------------------------------------------------------------------------
// Type for the generated error class
// ---------------------------------------------------------------------------

export interface TypedErrorClass<TContext = Record<string, unknown>> {
  new (
    message?: string,
    options?: ErrorInstanceOptions<TContext>,
  ): TypedError<TContext>;
  is(error: unknown): error is TypedError<TContext>;
  readonly name: string;
}

// ---------------------------------------------------------------------------
// Guard helper
// ---------------------------------------------------------------------------

/**
 * Create a standalone type guard function for any TypedError class.
 *
 * @example
 * const isNotFound = createGuard(NotFoundError);
 * if (isNotFound(err)) { ... }
 */
export function createGuard<TContext = Record<string, unknown>>(
  ErrorClass: TypedErrorClass<TContext>,
): (error: unknown) => error is TypedError<TContext> {
  return (error: unknown): error is TypedError<TContext> => ErrorClass.is(error);
}

// ---------------------------------------------------------------------------
// Error Registry
// ---------------------------------------------------------------------------

/**
 * Registry for managing multiple error types with identification support.
 *
 * @example
 * const registry = new ErrorRegistry();
 * registry.register(NotFoundError);
 * registry.register(AuthError);
 *
 * const match = registry.identify(err);
 */
export class ErrorRegistry {
  private readonly types: Map<string, TypedErrorClass> = new Map();

  /** Register an error type by its code. */
  register<TContext = Record<string, unknown>>(
    ErrorClass: TypedErrorClass<TContext>,
  ): void {
    // We need to get the code — instantiate a temporary instance
    const temp = new ErrorClass();
    this.types.set(temp.code, ErrorClass as TypedErrorClass);
  }

  /** Unregister an error type by its code. */
  unregister(code: string): boolean {
    return this.types.delete(code);
  }

  /** Check if an error matches any registered type and return the typed version. */
  identify(error: unknown): TypedError | null {
    if (!(error instanceof TypedError)) {
      return null;
    }
    const ErrorClass = this.types.get(error.code);
    if (ErrorClass && error instanceof ErrorClass) {
      return error;
    }
    return null;
  }

  /** Get all registered error codes. */
  get codes(): string[] {
    return Array.from(this.types.keys());
  }

  /** Get the number of registered types. */
  get size(): number {
    return this.types.size;
  }
}
