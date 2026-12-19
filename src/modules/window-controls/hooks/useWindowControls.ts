import {
  closeWindow,
  minimizeWindow,
  toggleMaximizeWindow,
} from "../services/windowControlService";

export const useWindowControls = () => ({
  minimize: minimizeWindow,
  toggleMaximize: toggleMaximizeWindow,
  close: closeWindow,
});
