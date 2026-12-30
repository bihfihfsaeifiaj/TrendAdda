
module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({
      error: "GET requests only"
    });
  }

  const key = process.env.YOUTUBE_API_KEY;

  if (!key) {
    return res.status(500).json({
      error: "YouTube API key is missing"
    });
  }

  try {
    const url = new URL(
      "https://youtube.googleapis.com/youtube/v3/videos"
    );

    url.search = new URLSearchParams({
      part: "snippet,statistics",
      chart: "mostPopular",
      regionCode: "IN",
      maxResults: "20"
    }).toString();

    const response = await fetch(url, {
      headers: {
        "X-Goog-Api-Key": key
      }
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(502).json({
        error: data.error?.message || "YouTube request failed"
      });
    }

    const items = (data.items || []).map(video => ({
      id: video.id,
      title: video.snippet.title,
      categoryId: video.snippet.categoryId,
      description: (video.snippet.description || "").slice(0, 300),
      sourceName: "YouTube",
      sourceUrl:
        "https://www.youtube.com/watch?v=" + video.id,
      thumbnailUrl:
        video.snippet.thumbnails?.medium?.url || "",
      viewCount: Number(video.statistics?.viewCount || 0),
      publishedAt: video.snippet.publishedAt,
      status: "live"
    }));

    res.setHeader(
      "Cache-Control",
      "s-maxage=1800, stale-while-revalidate=3600"
    );

    return res.status(200).json({
      success: true,
      source: "YouTube",
      region: "IN",
      fetchedAt: new Date().toISOString(),
      items
    });

  } catch (error) {
    return res.status(500).json({
      error: "Trend discovery unavailable"
    });
  }
};
