import { useEffect, useRef } from 'react';

export function RegisterDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose?: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        if (!onClose) {
          e.preventDefault();
        } else {
          onClose();
        }
      }}
      aria-label={title.replace(/([a-z])([A-Z])/g, '$1 $2')}
      className="m-auto bg-transparent text-inherit w-full max-w-2xl max-h-[94dvh] overflow-auto p-3 backdrop:bg-black/75 print:hidden"
    >
      {children}
    </dialog>
  );
}
