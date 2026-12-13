import * as MediaLibrary from "expo-media-library/legacy";

export interface LocalVideo {
  id: string;
  filename: string;
  uri: string;
  duration: number;
  width: number;
  height: number;
  creationTime: number;
  albumId: string | null;
}

export async function getDeviceVideos(): Promise<LocalVideo[]> {
  // Request permission
  const permission = await MediaLibrary.requestPermissionsAsync(false, [
    "video",
  ]);

  if (!permission.granted) {
    throw new Error("Media access permission denied.");
  }

  // Retrieve videos
  const result = await MediaLibrary.getAssetsAsync({
    mediaType: "video",
    first: 1000,
    sortBy: ["creationTime"],
  });

  // Format video information
  return result.assets.map((video) => ({
    id: video.id,
    filename: video.filename,
    uri: video.uri,
    duration: video.duration,
    width: video.width,
    height: video.height,
    creationTime: video.creationTime,
    albumId: video.albumId,
  }));
}
