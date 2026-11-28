import "./globals.css";

export const metadata = {
  title: "Road Complaint Helper",
  description: "Report road and street problems by speaking Hindi, English or Hinglish.",
};

export const viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
