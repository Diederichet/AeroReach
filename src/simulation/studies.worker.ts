import { studies } from "./studies";
self.onmessage = ({ data }) => self.postMessage(studies(data));
