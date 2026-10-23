import "./globals.css";

export const metadata = {
  title: "Kundali Reader",
  description: "Upload your D1 and D9 charts and get an in-depth Vedic reading.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
