# typed-error-factory

Lightweight TypeScript factory for creating typed, structured error classes with codes, context, cause chaining, serialization, and type guards. Zero dependencies.

## Install

```bash
npm install typed-error-factory
```

## Features

- **Error Factory** — Create strongly-typed error classes with a single call
- **Error Codes** — Assign machine-readable codes to every error type
- **Context Data** — Attach arbitrary typed context to errors
- **Cause Chaining** — Wrap underlying errors with full cause chain support
- **Serialization** — Convert errors to plain objects (JSON-safe) and back
- **Type Guards** — Built-in `instanceof`-style type guards for each error class
- **Zero Dependencies** — No runtime dependencies, tiny bundle size

## Quick Start

```typescript
import { createErrorType } from 'typed-error-factory';

// Define an error with a code and optional context shape
const AppError = createErrorType<{ userId?: string }>({
  name: 'AppError',
  code: 'APP_ERROR',
});

// Create a type guard
const isAppError = createErrorType.guard(AppError);

// Throw and catch
try {
  throw new AppError('Something went wrong', { context: { userId: '123' } });
} catch (err) {
  if (isAppError(err)) {
    console.log(err.code);        // 'APP_ERROR'
    console.log(err.context);     // { userId: '123' }
    console.log(err.toJSON());    // { name, message, code, context, stack, cause }
  }
}
```

## Cause Chaining

```typescript
try {
  JSON.parse('invalid');
} catch (cause) {
  throw new AppError('Parse failed', { cause });
}

// The cause chain is preserved in toJSON() output
```

## Error Registry

```typescript
import { ErrorRegistry } from 'typed-error-factory';

const registry = new ErrorRegistry();

registry.register(AppError);
registry.register(NotFoundError);

// Check any error against registered types
const typed = registry.identify(err);
```

## API

### `createErrorType<TContext>(options)`

Creates a new error class.

- `options.name` — Error class name (used in stack traces)
- `options.code` — Machine-readable error code string
- `options.defaultMessage` — Optional default message

### `ErrorRegistry`

Registry for managing multiple error types with identification support.

### `TypedError` (base class)

All created errors extend this base class with:

- `.code` — Error code string
- `.context` — Typed context data
- `.cause` — Underlying error (if any)
- `.toJSON()` — Serialize to plain object
- `.toString()` — Formatted string with code

## License

MIT
