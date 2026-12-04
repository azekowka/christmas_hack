"use client";

import { createContext, useActionState, useContext, useRef, useTransition, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/lib/errors";
import { SubmitButton } from "./client-ui";
import { Alert } from "./ui";

const PendingContext = createContext(false);

/** true while the surrounding ActionForm (or native form action) is running */
export function useFormPending() {
  const ctx = useContext(PendingContext);
  const { pending } = useFormStatus();
  return ctx || pending;
}

/**
 * Form bound to a server action returning ActionState. Unlike a plain
 * <form action>, it keeps the user's input when the server returns an error
 * and only resets on success when asked to.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  showSuccess = true,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  children: ReactNode | ((state: ActionState) => ReactNode);
  className?: string;
  resetOnSuccess?: boolean;
  showSuccess?: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const next = await action(prev, fd);
    if (next.ok && resetOnSuccess) formRef.current?.reset();
    return next;
  }, {});
  const [, startTransition] = useTransition();

  return (
    <PendingContext value={pending}>
      <form
        ref={formRef}
        className={className}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          startTransition(() => formAction(fd));
        }}
      >
        {typeof children === "function" ? children(state) : children}
        {state.error ? (
          <Alert tone="error" className="mt-3">
            {state.error}
          </Alert>
        ) : null}
        {showSuccess && state.ok && state.message ? (
          <Alert tone="success" className="mt-3">
            {state.message}
          </Alert>
        ) : null}
      </form>
    </PendingContext>
  );
}

/** A one-button form for a bound server action (e.g. "Mark as bought"). */
export function ActionButton({
  action,
  children,
  variant,
  size,
  className,
  confirm,
  formClassName,
}: {
  action: () => Promise<ActionState>;
  children: ReactNode;
  variant?: Parameters<typeof SubmitButton>[0]["variant"];
  size?: Parameters<typeof SubmitButton>[0]["size"];
  className?: string;
  confirm?: string;
  formClassName?: string;
}) {
  return (
    <ActionForm action={() => action()} className={formClassName} showSuccess={false}>
      <PendingSubmit variant={variant} size={size} className={className} confirm={confirm}>
        {children}
      </PendingSubmit>
    </ActionForm>
  );
}

/** Submit button for use inside <ActionForm>: shows the form's pending state. */
export function PendingSubmit(props: Parameters<typeof SubmitButton>[0]) {
  const pending = useContext(PendingContext);
  return <SubmitButton {...props} pending={pending || props.pending} />;
}
