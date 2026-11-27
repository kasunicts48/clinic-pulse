/**
 * Stub for jspdf's optional SVG path. ClinicPulse PDF export uses raster
 * images only (html2canvas → JPEG), so canvg/core-js must not be loaded.
 */
export class Canvg {
  static async from(): Promise<never> {
    throw new Error('canvg is stubbed; SVG rendering is not available')
  }

  async render(): Promise<void> {
    throw new Error('canvg is stubbed; SVG rendering is not available')
  }
}

export default { Canvg }
