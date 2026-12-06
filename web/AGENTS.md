# Review frontend

- Keep TypeScript strict and enable `noUncheckedIndexedAccess`. Accept external messages as `unknown` and validate them at runtime. Use discriminated unions for mutually exclusive states or props.
- Keep React state near the components that use it. Derive values during render and handle user actions in event handlers. Use effects to connect to external systems such as SSE and the preview iframe.
- Put Tailwind utilities next to the JSX they style. Write complete class names for each variant. Define semantic tokens in `src/theme.css` and style Base UI controls with their state attributes.
- Keep each feature in one folder. Extract a component when it has a clear responsibility and a smaller interface simplifies the caller. Use `ui/` for controls shared by features.
