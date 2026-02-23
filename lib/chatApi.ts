
interface ChatRequest {
  message: string;
  session_id: string;
  user_id?: string;
  context: any;
}

interface ChatResponse {
  reply: string;
  session_id: string;
}

/**
 * Thirrja e Supabase Edge Function me Auth Token opsional
 */
export const callKedsChatApi = async (req: ChatRequest): Promise<ChatResponse> => {
  const SUPABASE_URL = "https://your-project.supabase.co"; // Replace with real URL
  const endpoint = `${SUPABASE_URL}/functions/v1/keds-chat`;
  
  // Marrim tokenin nga localStorage nëse ekziston (sesioni aktual)
  // Shënim: App-i yt ruan session email, kjo logjikë mund të zgjerohet për auth të plotë
  const token = localStorage.getItem('supabase_access_token'); 

  const headers: HeadersInit = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(req)
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || "Failed to fetch bot response");
  }

  return await response.json();
};
