"use client";

import { useState } from "react";

export default function TestDemoPage() {
    const [isLoading, setIsLoading] = useState(false);
    const [result, setResult] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);

    const testDemoLogin = async () => {
        setIsLoading(true);
        setError(null);
        setResult(null);

        try {
            console.log("🧪 Testing demo login API directly...");
            const BACKEND_URL = "https://ragstudioapi.wajahatlabs.com";

            const response = await fetch(`${BACKEND_URL}/api/auth/demo-login/`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({}),
            });

            console.log("📡 Response status:", response.status);

            const data = await response.json();
            console.log("📋 Response data:", data);

            if (response.ok) {
                setResult(data);
                // Store tokens in localStorage
                localStorage.setItem("demo_access_token", data.access);
                localStorage.setItem("demo_refresh_token", data.refresh);
                localStorage.setItem("demo_session_id", data.session_id);
                localStorage.setItem("demo_user_info", JSON.stringify(data.user));
                localStorage.setItem("is_demo_user", "true");
            } else {
                setError(`HTTP ${response.status}: ${JSON.stringify(data)}`);
            }
        } catch (err: any) {
            console.error("❌ Error:", err);
            setError(err.message || "Unknown error");
        } finally {
            setIsLoading(false);
        }
    };

    const checkLocalStorage = () => {
        const demoToken = localStorage.getItem("demo_access_token");
        const demoUser = localStorage.getItem("demo_user_info");
        const isDemo = localStorage.getItem("is_demo_user");

        setResult({
            hasToken: !!demoToken,
            tokenPreview: demoToken ? `${demoToken.substring(0, 20)}...` : null,
            isDemoUser: isDemo === "true",
            userInfo: demoUser ? JSON.parse(demoUser) : null,
        });
    };

    return (
        <div style={{ padding: "2rem", maxWidth: "600px", margin: "0 auto", fontFamily: "monospace" }}>
            <h1>🧪 Demo Login Test Page</h1>

            <div style={{ marginBottom: "1rem" }}>
                <button
                    onClick={testDemoLogin}
                    disabled={isLoading}
                    style={{
                        padding: "0.5rem 1rem",
                        background: isLoading ? "#ccc" : "#6366f1",
                        color: "white",
                        border: "none",
                        borderRadius: "4px",
                        cursor: isLoading ? "not-allowed" : "pointer",
                    }}
                >
                    {isLoading ? "Testing..." : "Test Demo Login API"}
                </button>

                <button
                    onClick={checkLocalStorage}
                    style={{
                        padding: "0.5rem 1rem",
                        marginLeft: "0.5rem",
                        background: "#10b981",
                        color: "white",
                        border: "none",
                        borderRadius: "4px",
                        cursor: "pointer",
                    }}
                >
                    Check LocalStorage
                </button>
            </div>

            {error && (
                <div style={{ padding: "1rem", background: "#fee", border: "1px solid #f88", borderRadius: "4px", marginBottom: "1rem" }}>
                    <strong>Error:</strong> {error}
                </div>
            )}

            {result && (
                <div style={{ padding: "1rem", background: "#efe", border: "1px solid #8f8", borderRadius: "4px" }}>
                    <h3>Result:</h3>
                    <pre style={{ whiteSpace: "pre-wrap", fontSize: "0.9rem" }}>
                        {JSON.stringify(result, null, 2)}
                    </pre>
                </div>
            )}

            <div style={{ marginTop: "2rem", padding: "1rem", background: "#f3f4f6", borderRadius: "4px" }}>
                <h3>Instructions:</h3>
                <ol>
                    <li>Click "Test Demo Login API" to test the backend directly</li>
                    <li>Check browser console for detailed logs</li>
                    <li>Click "Check LocalStorage" to verify tokens are stored</li>
                    <li>If successful, try navigating to /dashboard manually</li>
                </ol>
            </div>
        </div>
    );
}
