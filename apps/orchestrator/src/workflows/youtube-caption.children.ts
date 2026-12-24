import { youtubeCaptionWorkflowId } from '@gitroom/helpers/utils/youtube.caption.workflow';

export { youtubeCaptionWorkflowId };

export type PendingYoutubeCaption = {
  id: string;
  postId: string;
  language: string;
  retryGeneration: number;
};

type CaptionChildOptions = {
  workflowId: string;
  // 플랫폼 큐 워커는 액티비티만 돌린다. 워크플로는 main 큐에서만 실행된다
  taskQueue: 'main';
  parentClosePolicy: 'ABANDON';
};

export const completePostAndStartYoutubeCaptions = async (input: {
  postId: string;
  releaseId: string;
  releaseURL: string;
  providerIdentifier: string;
  updatePost: (
    postId: string,
    releaseId: string,
    releaseURL: string
  ) => Promise<unknown>;
  getPending: (postId: string) => Promise<PendingYoutubeCaption[]>;
  startChild: (
    track: PendingYoutubeCaption,
    options: CaptionChildOptions
  ) => Promise<unknown>;
}) => {
  await input.updatePost(input.postId, input.releaseId, input.releaseURL);

  if (
    input.providerIdentifier.split('-')[0].toLowerCase() !== 'youtube'
  ) {
    return;
  }

  try {
    const tracks = await input.getPending(input.postId);
    for (const track of tracks) {
      try {
        await input.startChild(track, {
          workflowId: youtubeCaptionWorkflowId(
            track.postId,
            track.language,
            track.retryGeneration
          ),
          taskQueue: 'main',
          parentClosePolicy: 'ABANDON',
        });
      } catch {
        // Starting one language must not affect the published video or siblings.
      }
    }
  } catch {
    // Caption persistence/dispatch is deliberately outside video success.
  }
};
