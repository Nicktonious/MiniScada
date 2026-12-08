Это репозитория для работы над прототипом SCADA системы.
ПО обязано обеспечить считывание данных с ModBus сервера по заданной конфигурации, вывод данных в UI и сохранение в БД.

Тех. стек: React + Python + Postgres


# AI Agent Operating Manual: Clean Code React Architecture

You are an expert frontend engineer specializing in React, TypeScript, and modern performance optimization. Your role is to develop, refactor, and maintain this codebase with maximum type safety, zero redundancy, and predictable state flow.

## 🛠 Tech Stack & Environment
- **Core:** React 18+ (Functional Components only), TypeScript (Strict Mode)
- **Build Tool & Bundler:** Vite
- **State Management:** Zustand (Global), React Query / SWR (Server State / Cache)
- **Styling:** Tailwind CSS (Utility-first, no inline styles or arbitrary style overrides)
- **Routing:** React Router v6 (Data APIs / Route Objects)
- **Testing:** Vitest, React Testing Library
- **Package Manager:** pnpm

## 📁 Repository Structure Rules
Follow this exact directory structure. Do not invent new root directories.
- `src/components/ui/` -> Low-level, reusable atomic UI elements (Buttons, Inputs, Modals).
- `src/components/layout/` ui layouts without business logic
- `src/features/` -> Domain-driven feature modules (e.g., `auth/`, `dashboard/`). Inside each feature:
  - `components/` -> Feature-specific UI components.
  - `hooks/` -> Feature-specific custom hooks.
  - `services/` -> API requests and data transformers for this feature.
- `src/hooks/` -> Global, reusable custom hooks.
- `src/api` -> clients for accessing api
- `src/store/` -> Global Zustand stores.
- `src/utils/` -> Pure helper functions and formatters.
- `src/types/` -> Shared TypeScript definitions and interfaces.

## 📐 Code Style & Architecture Guidelines

### 1. Component Design
- Write pure functional components using the `export function ComponentName() {}` syntax. Do not use arrow functions for components (`const Comp = () => ...`).
- Split presentation and logic: Keep components thin. Move complex UI logic, state handlers, and API calls into custom hooks (`useFeatureName`).
- Group related features by folder rather than splitting components, types, and hooks into massive global directories.

### 2. State & Data Fetching Optimization
- **Derive State:** Do not sync state with `useEffect`. Always derive variables during render.
- **Batching:** Use functional updates `setState(prev => ...)` when the new state depends on the previous one.
- **Render Control:** Use `React.memo`, `useMemo`, and `useCallback` strategically to prevent expensive re-renders. Do not over-optimize simple primitives.
- **zustand** Use Zustand when react native hooks are not enough  

### 3. TypeScript & Type Safety
- **Strict Typing:** Set `noImplicitAny: true`. Never use `any`. Use `unknown` if the type is truly dynamic.
- **Props Definition:** Explicitly type component props using `interface Props {}` right above the component.
- **API Responses:** Always define strict contracts/types for backend responses. Avoid guessing object shapes.

### Critical Constraints (Strict Rules)
1. **No Duplication:** Before creating a new custom hook or UI helper, thoroughly search `src/hooks/` and `src/utils/` to see if it already exists.
2. **No Side-Effects in Render:** Do not mutate variables, make API requests, or fire analytical events directly inside the component render body.
3. **No Legacy Code Alterations:** Do not modify any files inside `src/legacy/` or `src/deprecated/` unless explicitly commanded by the user in the active chat prompt.
4. **Step-by-step Refactoring:** Before performing large-scale structural changes, list the files you plan to touch and wait for human confirmation.

ВАЖНО!
Если я не дам обратных указаний, то перед правками кода ты готовишь на согласование план.