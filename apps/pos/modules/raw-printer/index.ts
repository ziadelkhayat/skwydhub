// The RawPrinter native module (Android); missing in the web preview, where printing falls back to the browser's print window.
import { requireOptionalNativeModule } from "expo";
type RawPrinter = {
  print(host: string, port: number, data: string, timeout: number): Promise<boolean>;
  // one line drawn as a picture (ESC/POS raster, base64): for letters the printer has no font for (Arabic, …)
  raster?(line: string, width: number, cols: number): Promise<string>;
};
export default requireOptionalNativeModule<RawPrinter>("RawPrinter");
