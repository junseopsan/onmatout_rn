import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import Dialog from "../components/ui/Dialog";
import Snackbar from "../components/ui/Snackbar";

interface SnackbarState {
  visible: boolean;
  message: string;
  type?: "success" | "error" | "info" | "warning";
  duration?: number;
  action?: {
    label: string;
    onPress: () => void;
  };
}

interface DialogState {
  visible: boolean;
  title?: string;
  message?: string;
  type?: "info" | "success" | "warning" | "error";
  buttons?: {
    text: string;
    onPress: () => void;
    style?: "default" | "cancel" | "destructive";
  }[];
}

interface NotificationContextType {
  showSnackbar: (
    message: string,
    type?: "success" | "error" | "info" | "warning",
    duration?: number,
    action?: { label: string; onPress: () => void },
  ) => void;
  showDialog: (
    title: string,
    message: string,
    type?: "info" | "success" | "warning" | "error",
    buttons?: {
      text: string;
      onPress: () => void;
      style?: "default" | "cancel" | "destructive";
    }[],
  ) => void;
  hideSnackbar: () => void;
  hideDialog: () => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(
  undefined,
);

export const useNotification = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error(
      "useNotification must be used within a NotificationProvider",
    );
  }
  return context;
};

interface NotificationProviderProps {
  children: ReactNode;
}

export const NotificationProvider: React.FC<NotificationProviderProps> = ({
  children,
}) => {
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    visible: false,
    message: "",
    type: "info",
    duration: 3000,
  });

  const [dialog, setDialog] = useState<DialogState>({
    visible: false,
    title: "",
    message: "",
    type: "info",
    buttons: [],
  });

  // 이 함수들은 한 번 만들어 계속 같은 것을 쓴다.
  // 그릴 때마다 새로 만들면, 이 함수에 기대는 화면의 효과가 스낵바를 띄울 때마다 다시 돌아 끝없이 되풀이될 수 있다.
  const showSnackbar = useCallback(
    (
      message: string,
      type: "success" | "error" | "info" | "warning" = "info",
      duration: number = 3000,
      action?: { label: string; onPress: () => void },
    ) => {
      setSnackbar({
        visible: true,
        message,
        type,
        duration,
        action,
      });
    },
    [],
  );

  const showDialog = useCallback(
    (
      title: string,
      message: string,
      type: "info" | "success" | "warning" | "error" = "info",
      buttons: {
        text: string;
        onPress: () => void;
        style?: "default" | "cancel" | "destructive";
      }[] = [],
    ) => {
      setDialog({
        visible: true,
        title,
        message,
        type,
        buttons,
      });
    },
    [],
  );

  const hideSnackbar = useCallback(() => {
    setSnackbar((prev) => ({ ...prev, visible: false }));
  }, []);

  const hideDialog = useCallback(() => {
    setDialog((prev) => ({ ...prev, visible: false }));
  }, []);

  const value: NotificationContextType = useMemo(
    () => ({ showSnackbar, showDialog, hideSnackbar, hideDialog }),
    [showSnackbar, showDialog, hideSnackbar, hideDialog],
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <Snackbar
        visible={snackbar.visible}
        message={snackbar.message}
        type={snackbar.type}
        duration={snackbar.duration}
        action={snackbar.action}
        onHide={hideSnackbar}
      />
      <Dialog
        visible={dialog.visible}
        title={dialog.title}
        message={dialog.message}
        type={dialog.type}
        buttons={dialog.buttons}
        onClose={hideDialog}
      />
    </NotificationContext.Provider>
  );
};
