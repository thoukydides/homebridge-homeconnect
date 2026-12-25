# Add an appliance type or capability (rare)

Copy an existing example; read only what you need.

## Appliance type
1. Class in `src/appliance-{cooking,cleaning,cooling}.ts`: a mixin chain over `ApplianceGeneric`. See `ApplianceLaundry` for a shared base. Register keys (`this.hasMode`, `hasEvent`, etc.) synchronously in the constructor.
2. Entry in the factory map in `src/platform.ts`, keyed by the exact `ha.type`.
3. Scopes in `src/api-auth-types.ts`: the type, plus `-Monitor`, `-Control`, `-Settings`.
4. Icon `src/homebridge-ui/public/images/icon-<lowercased type>.svg`.
5. `README.md` appliance list and `package.json` keywords.
6. Optional: a mock in `src/mock/`.

## Capability mixin
- New `src/has-<capability>.ts`; `src/has-childlock.ts` is a small template.
- The first generic parameter MUST be `TBase`, or lint demands a return type.
- Constructor: `super(...args as ConstructorParameters<TBase>)`, then `this.asyncInitialise('Name', this.initHasXxx())`.
- Optional features: return early unless `this.hasOptionalFeature(service, name)`.
- Check the appliance supports it (via `getCached`) before adding services or characteristics.

API keys needed by either: see `.agents/api-values.md`.
