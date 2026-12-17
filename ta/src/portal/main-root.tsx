// The portal: Tremor's templates (see App.tsx) with their own stylesheet
import { HashRouter } from "react-router";
import PortalApp from "./App";
import "./portal.css";

export default function PortalRoot() {
  return <HashRouter><PortalApp /></HashRouter>;
}
