import { render } from "solid-js/web";
import { AppRouter } from "@/app/router/AppRouter";
import { logInfo } from "@/modules/logging/services/logger";
import "@/app/styles/index.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Root element not found");
}

logInfo("app", "应用启动");
render(() => <AppRouter />, root);
