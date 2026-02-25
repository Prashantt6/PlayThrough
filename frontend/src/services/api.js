const BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";

export const startHLS = async (videoUrl) => {
  const response = await fetch(`${BASE_URL}/api/hls`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ url: videoUrl }),
  });

  if (!response.ok) {
    throw new Error("Failed to start streaming");
  }

  return response.json();
};

export const stopHLS = async (id) => {
  if(!id) return 

  await fetch(`${BASE_URL}/api/hls/${id}/stop`, {
    method: "POST",
  })
};
