import type { Metadata } from "next";
import { Space_Grotesk, Syne } from "next/font/google";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Providers from "@/components/Providers";
import { Toaster } from "sonner";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
    variable: "--font-space-grotesk",
    subsets: ["latin"],
    weight: ["300", "400", "500", "600", "700"],
    display: "swap",
});

const syne = Syne({
    variable: "--font-syne",
    subsets: ["latin"],
    weight: ["400", "500", "600", "700", "800"],
    display: "swap",
});

export const metadata: Metadata = {
    title: {
        default: "RAG Studio — Production-grade AI Retrieval",
        template: "%s · RAG Studio",
    },
    description:
        "Build AI assistants that actually understand your business. Production-grade RAG with hybrid search, evaluation, analytics, and one-click deployment.",
};

export default function RootLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    return (
        <html lang="en" className={`${spaceGrotesk.variable} ${syne.variable}`}>
            <body className="font-sans antialiased min-h-screen flex flex-col bg-[#F7F6F1]">
                <Providers>
                    <Navbar />
                    <main className="flex-1 flex flex-col">{children}</main>
                    <Footer />
                    <Toaster
                        theme="light"
                        position="top-right"
                        closeButton
                        richColors
                        toastOptions={{
                            style: {
                                fontFamily: "var(--font-space-grotesk), system-ui, sans-serif",
                                fontSize: "13px",
                                borderRadius: "8px",
                            },
                        }}
                    />
                </Providers>
            </body>
        </html>
    );
}
