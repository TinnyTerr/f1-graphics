import control from "./control.html";
import overlay from "./index.html";
import { createServer } from "./server/index";

await createServer(
	overlay as unknown as Response,
	control as unknown as Response,
);
