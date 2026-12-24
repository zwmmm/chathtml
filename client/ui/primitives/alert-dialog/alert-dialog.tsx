import {
  useAccessibilityFocus,
  useComposedRefs,
  useControllableState,
  useRestoreAccessibilityFocus,
} from '../hooks';
import { Modal } from 'react-native';
import { Slot } from '../slot';
import * as React from 'react';
import { BackHandler, Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import type {
  ActionProps,
  ActionRef,
  CancelProps,
  CancelRef,
  ContentProps,
  ContentRef,
  DescriptionProps,
  DescriptionRef,
  OverlayProps,
  OverlayRef,
  PortalProps,
  RootContext,
  RootProps,
  RootRef,
  TitleProps,
  TitleRef,
  TriggerProps,
  TriggerRef,
} from './types';

const AlertDialogContext = React.createContext<(RootContext & { nativeID: string }) | null>(null);
type RootComponentProps = RootProps & React.RefAttributes<RootRef>;

const Root = ({
  asChild,
  open: openProp,
  defaultOpen,
  onOpenChange: onOpenChangeProp,
  ref,
  ...viewProps
}: RootComponentProps) => {
  const nativeID = React.useId();
  const [open = false, onOpenChange] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen,
    onChange: onOpenChangeProp,
  });
  const Component = asChild ? Slot : View;
  return (
    <AlertDialogContext.Provider
      value={{
        open,
        onOpenChange,
        nativeID,
      }}
    >
      <Component ref={ref} {...viewProps} />
    </AlertDialogContext.Provider>
  );
};

Root.displayName = 'RootNativeAlertDialog';

function useRootContext() {
  const context = React.useContext(AlertDialogContext);
  if (!context) {
    throw new Error(
      'AlertDialog compound components cannot be rendered outside the AlertDialog component'
    );
  }
  return context;
}
type TriggerComponentProps = TriggerProps & React.RefAttributes<TriggerRef>;

const Trigger = ({
  asChild,
  onPress: onPressProp,
  disabled = false,
  ref,
  ...props
}: TriggerComponentProps) => {
  const { open: value, onOpenChange } = useRootContext();
  const triggerRef = React.useRef<TriggerRef>(null);
  const composedRef = useComposedRefs(ref, triggerRef);
  useRestoreAccessibilityFocus(value, triggerRef);

  function onPress(ev: GestureResponderEvent) {
    onOpenChange(!value);
    onPressProp?.(ev);
  }

  const Component = asChild ? Slot : Pressable;
  return (
    <Component
      ref={composedRef}
      aria-disabled={disabled ?? undefined}
      aria-expanded={value}
      role='button'
      accessibilityState={{ disabled: disabled ?? false, expanded: value }}
      onPress={onPress}
      disabled={disabled ?? undefined}
      {...props}
    />
  );
};

Trigger.displayName = 'TriggerNativeAlertDialog';

function Portal({ forceMount, children }: PortalProps) {
  const value = useRootContext();

  if (!forceMount) {
    if (!value.open) {
      return null;
    }
  }

  return (
    <Modal transparent visible={value.open} onRequestClose={() => value.onOpenChange(false)}>
      <AlertDialogContext.Provider value={value}>{children}</AlertDialogContext.Provider>
    </Modal>
  );
}
type OverlayComponentProps = OverlayProps & React.RefAttributes<OverlayRef>;

const Overlay = ({ asChild, forceMount, ref, ...props }: OverlayComponentProps) => {
  const { open: value } = useRootContext();

  if (!forceMount) {
    if (!value) {
      return null;
    }
  }

  const Component = asChild ? Slot : View;
  return <Component ref={ref} {...props} />;
};

Overlay.displayName = 'OverlayNativeAlertDialog';
type ContentComponentProps = ContentProps & React.RefAttributes<ContentRef>;

const Content = ({ asChild, forceMount, ref, ...props }: ContentComponentProps) => {
  const { open: value, onOpenChange } = useRootContext();
  const accessibilityFocusRef = useAccessibilityFocus<ContentRef>(value);
  const composedRef = useComposedRefs(ref, accessibilityFocusRef);

  React.useEffect(() => {
    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      onOpenChange(false);
      return true;
    });

    return () => {
      backHandler.remove();
    };
  }, []);

  if (!forceMount) {
    if (!value) {
      return null;
    }
  }

  const Component = asChild ? Slot : View;
  return (
    <Component
      ref={composedRef}
      role='alertdialog'
      aria-modal={true}
      onAccessibilityEscape={() => onOpenChange(false)}
      {...props}
    />
  );
};

Content.displayName = 'ContentNativeAlertDialog';
type CancelComponentProps = CancelProps & React.RefAttributes<CancelRef>;

const Cancel = ({
  asChild,
  onPress: onPressProp,
  disabled = false,
  ref,
  ...props
}: CancelComponentProps) => {
  const { onOpenChange } = useRootContext();

  function onPress(ev: GestureResponderEvent) {
    if (disabled) return;
    onOpenChange(false);
    onPressProp?.(ev);
  }

  const Component = asChild ? Slot : Pressable;
  return (
    <Component
      ref={ref}
      aria-disabled={disabled ?? undefined}
      role='button'
      accessibilityState={{ disabled: disabled ?? false }}
      onPress={onPress}
      disabled={disabled ?? undefined}
      {...props}
    />
  );
};

Cancel.displayName = 'CloseNativeAlertDialog';
type ActionComponentProps = ActionProps & React.RefAttributes<ActionRef>;

const Action = ({
  asChild,
  onPress: onPressProp,
  disabled = false,
  ref,
  ...props
}: ActionComponentProps) => {
  const { onOpenChange } = useRootContext();

  function onPress(ev: GestureResponderEvent) {
    if (disabled) return;
    onOpenChange(false);
    onPressProp?.(ev);
  }

  const Component = asChild ? Slot : Pressable;
  return (
    <Component
      ref={ref}
      aria-disabled={disabled ?? undefined}
      role='button'
      accessibilityState={{ disabled: disabled ?? false }}
      onPress={onPress}
      disabled={disabled ?? undefined}
      {...props}
    />
  );
};

Action.displayName = 'ActionNativeAlertDialog';
type TitleComponentProps = TitleProps & React.RefAttributes<TitleRef>;

const Title = ({ asChild, ref, ...props }: TitleComponentProps) => {
  const Component = asChild ? Slot : Text;
  return <Component ref={ref} role='heading' {...props} />;
};

Title.displayName = 'TitleNativeAlertDialog';
type DescriptionComponentProps = DescriptionProps & React.RefAttributes<DescriptionRef>;

const Description = ({ asChild, ref, ...props }: DescriptionComponentProps) => {
  const Component = asChild ? Slot : Text;
  return <Component ref={ref} {...props} />;
};

Description.displayName = 'DescriptionNativeAlertDialog';

export {
  Action,
  Cancel,
  Content,
  Description,
  Overlay,
  Portal,
  Root,
  Title,
  Trigger,
  useRootContext,
};
