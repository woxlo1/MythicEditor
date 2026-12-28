import { h, render } from "preact";
import { App } from "./App";
import { LocaleProvider } from "./lib/i18n";

render(<LocaleProvider><App /></LocaleProvider>, document.getElementById("app")!);
