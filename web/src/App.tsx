import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { BackToTop } from "./components/BackToTop";
import { ScrollToHash } from "./components/ScrollToHash";
import { I18nProvider } from "./i18n";
import { ThemeProvider } from "./lib/theme";
import { ToastProvider } from "./lib/toast";
import { Home } from "./pages/home/Home";
import { NotFound } from "./pages/NotFound";
// Chat is code-split and loaded on idle (see ChatLoader)
import { ChatLoader } from "./components/chat/ChatLoader";

// Docs and Map are separate chunks so the landing page doesn't download them
const Docs = lazy(() => import("./pages/docs/Docs"));
const MapPage = lazy(() => import("./pages/map/MapPage"));

/** The Playground was removed; its URL now goes to the docs, where every endpoint has a Send button. Keeps ?lang. */
function PlaygroundRedirect() {
    const lang = new URLSearchParams(useLocation().search).get("lang");
    return <Navigate to={lang === "km" ? "/docs?lang=km" : "/docs"} replace />;
}

export function App() {
    return (
        <I18nProvider>
            <ThemeProvider>
                <ToastProvider>
                    <BrowserRouter>
                        <ScrollToHash />
                        <Routes>
                            <Route path="/" element={<Home />} />
                            <Route path="/demo" element={<Home />} />
                            <Route path="/docs" element={<Suspense fallback={<div className="min-h-screen" />}><Docs /></Suspense>} />
                            <Route path="/docs/*" element={<Suspense fallback={<div className="min-h-screen" />}><Docs /></Suspense>} />
                            <Route path="/playground/*" element={<PlaygroundRedirect />} />
                            <Route path="/map" element={<Suspense fallback={<div className="min-h-screen" />}><MapPage /></Suspense>} />
                            <Route path="*" element={<NotFound />} />
                        </Routes>
                        <ChatLoader />
                        <BackToTop />
                    </BrowserRouter>
                </ToastProvider>
            </ThemeProvider>
        </I18nProvider>
    );
}
