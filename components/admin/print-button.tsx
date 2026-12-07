"use client";

export function PrintButton() {
  return (
    <button
      className="btn btn-outline"
      type="button"
      onClick={() => window.print()}
      style={{ width: "auto", minHeight: 48 }}
    >
      พิมพ์ / บันทึก PDF
    </button>
  );
}
