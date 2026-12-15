// Tremor Toaster [v0.0.0]


import { useToast } from './lib/useToast';

import { Toast, ToastProvider, ToastViewport } from './Toast';

// closeLabel and label let a translated page name the close button and the
// notifications region; left out, they stay "Close" and "Notifications (F8)".
const Toaster = ({ closeLabel, label }: { closeLabel?: string; label?: string } = {}) => {
  const { toasts } = useToast();

  return (
    <ToastProvider swipeDirection="right">
      {toasts.map(({ id, ...props }) => {
        return <Toast key={id} closeLabel={closeLabel} {...props} />;
      })}
      <ToastViewport label={label} />
    </ToastProvider>
  );
};

export { Toaster };
