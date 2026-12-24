import 'reflect-metadata';
import { InstagramProvider } from '@gitroom/nestjs-libraries/integrations/social/instagram.provider';
import { ThreadsProvider } from '@gitroom/nestjs-libraries/integrations/social/threads.provider';
import { TiktokProvider } from '@gitroom/nestjs-libraries/integrations/social/tiktok.provider';
import { YoutubeProvider } from '@gitroom/nestjs-libraries/integrations/social/youtube.provider';

// 실제 네트워크를 쓰지 않는다. 플랫폼으로 나가는 요청의 주소와 본문만 본다.
type Call = { url: URL; method: string; body: any };
let calls: Call[];

const readBody = (body: any) => {
  if (body instanceof FormData) {
    return Object.fromEntries(body.entries());
  }
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
};

const mockFetch = (answer: (url: URL, method: string) => any) => {
  global.fetch = jest.fn(async (input: any, init: any = {}) => {
    const url = new URL(String(input));
    const method = init.method || 'GET';
    calls.push({ url, method, body: readBody(init.body) });
    return new Response(JSON.stringify(answer(url, method)), {
      status: 200,
      headers: {
        'content-length': '1000',
        location: 'https://upload.example/session',
      },
    });
  }) as any;
};

const integration = { internalId: 'user-1', profile: 'me' } as any;
const mp4 = { id: 'm1', path: 'https://media.example/a.mp4' };
const png = { id: 'm2', path: 'https://media.example/b.png' };
const post = (settings: any, media: any[] = []) =>
  [{ id: 'post-1', message: 'hello', settings, media }] as any;

beforeEach(() => {
  calls = [];
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});

describe('TikTok', () => {
  const send = async (settings: any, media: any[]) => {
    mockFetch(() => ({ data: { publish_id: 'v_inbox_1' } }));
    await new TiktokProvider().postPending('id', 'token', post(settings, media), integration);
    return calls.find((c) => c.url.hostname === 'open.tiktokapis.com')!;
  };

  it('sends an UPLOAD video to the inbox without post_mode or media_type', async () => {
    const call = await send({ content_posting_method: 'UPLOAD', title: 't' }, [mp4]);
    expect(call.url.pathname).toBe('/v2/post/publish/inbox/video/init/');
    expect(call.body.source_info).toMatchObject({ source: 'FILE_UPLOAD', video_size: 1000 });
    expect(call.body).not.toHaveProperty('post_mode');
    expect(call.body).not.toHaveProperty('media_type');
  });

  it('sends an UPLOAD photo post as MEDIA_UPLOAD', async () => {
    const call = await send({ content_posting_method: 'UPLOAD', title: 't' }, [png]);
    expect(call.url.pathname).toBe('/v2/post/publish/content/init/');
    expect(call.body).toMatchObject({ post_mode: 'MEDIA_UPLOAD', media_type: 'PHOTO' });
  });

  it('publishes a DIRECT_POST video directly', async () => {
    const call = await send(
      { content_posting_method: 'DIRECT_POST', privacy_level: 'SELF_ONLY', video_made_with_ai: true },
      [mp4]
    );
    expect(call.url.pathname).toBe('/v2/post/publish/video/init/');
    expect(call.body.post_info.is_aigc).toBe(true);
  });
});

describe('Threads', () => {
  const provider = new ThreadsProvider();
  const send = async (settings: any, media: any[] = []) => {
    mockFetch(() => ({ id: 'container-1' }));
    const [response] = await provider.postPending('user-1', 'token', post(settings, media), integration);
    return response;
  };
  const settings = {
    reply_control: 'mentioned_only',
    topic_tag: 'topic',
    link_attachment: 'https://example.com',
    made_with_ai: true,
  };

  it('adds the reply, topic, link and AI options to a text post', async () => {
    await send(settings);
    expect(calls[0].body).toMatchObject({
      reply_control: 'mentioned_only',
      topic_tag: 'topic',
      link_attachment: 'https://example.com',
      is_made_with_ai: 'true',
    });
  });

  it('adds the options to a single media post, never the link', async () => {
    await send(settings, [mp4]);
    const params = Object.fromEntries(calls[0].url.searchParams);
    expect(params).toMatchObject({
      reply_control: 'mentioned_only',
      topic_tag: 'topic',
      is_made_with_ai: 'true',
      media_type: 'VIDEO',
    });
    expect(params).not.toHaveProperty('link_attachment');
  });

  it('puts the options on the carousel container, not on its children', async () => {
    const response = await send(settings, [mp4, png]);
    expect(calls).toHaveLength(2);
    for (const { url } of calls) {
      expect(url.searchParams.has('is_made_with_ai')).toBe(false);
      expect(url.searchParams.has('reply_control')).toBe(false);
    }

    calls = [];
    // 워크플로를 거치며 JSON 으로 저장되므로 같은 조건으로 넘긴다
    await provider.finalizePost(
      'token',
      JSON.parse(JSON.stringify(response.pendingData)),
      integration
    );
    expect(Object.fromEntries(calls[0].url.searchParams)).toMatchObject({
      media_type: 'CAROUSEL',
      reply_control: 'mentioned_only',
      topic_tag: 'topic',
      is_made_with_ai: 'true',
    });
  });

  it('sends none of the options when they are not set', async () => {
    await send({ made_with_ai: false });
    expect(Object.keys(calls[0].body).sort()).toEqual(['access_token', 'media_type', 'text']);
  });

  it('rejects a link on a media post and an invalid topic', async () => {
    await expect(provider.checkValidity([[mp4]], settings)).resolves.toMatch(/text-only/);
    await expect(provider.checkValidity([[]], { topic_tag: 'a.b' })).resolves.toMatch(/Topic tag/);
    await expect(provider.checkValidity([[]], settings)).resolves.toBe(true);
  });
});

describe('Instagram', () => {
  const provider = new InstagramProvider();
  const settings = {
    post_type: 'post',
    made_with_ai: true,
    cover: { path: 'https://media.example/cover.png' },
    user_tags: [{ label: '@friend' }],
    location_id: '123',
    alt_text: 'description',
  };
  const send = async (value: any, media: any[]) => {
    mockFetch((url, method) =>
      method === 'POST' ? { id: 'container-1' } : { status_code: 'FINISHED' }
    );
    const [response] = await provider.postPending('user-1', 'token', post(value, media), integration);
    return response;
  };
  const containers = () => calls.filter((c) => c.method === 'POST' && c.url.pathname.endsWith('/media'));

  it('applies cover, tags, location and AI label to a reel', async () => {
    await send(settings, [{ ...mp4, thumbnail: 'https://media.example/other.png' }]);
    const params = containers()[0].url.searchParams;
    expect(params.getAll('cover_url')).toEqual(['https://media.example/cover.png']);
    expect(JSON.parse(params.get('user_tags')!)).toEqual([{ username: 'friend' }]);
    expect(params.get('location_id')).toBe('123');
    expect(params.get('is_ai_generated')).toBe('true');
    expect(params.has('alt_text')).toBe(false);
  });

  it('applies the alt text to an image, the text of the media wins', async () => {
    await send(settings, [png]);
    await send(settings, [{ ...png, alt: 'from media' }]);
    expect(containers().map((c) => c.url.searchParams.get('alt_text'))).toEqual([
      'description',
      'from media',
    ]);
  });

  it('puts the tags and the AI label on the carousel container only', async () => {
    const response = await send(settings, [png, png]);
    for (const { url } of containers()) {
      expect(url.searchParams.has('user_tags')).toBe(false);
      expect(url.searchParams.has('location_id')).toBe(false);
    }

    let data = JSON.parse(JSON.stringify(response.pendingData));
    calls = [];
    const check = await provider.checkPostStatus('token', data, integration);
    data = JSON.parse(JSON.stringify((check as any).pendingData));
    await provider.finalizePost('token', data, integration);
    const params = containers()[0].url.searchParams;
    expect(params.get('media_type')).toBe('CAROUSEL');
    expect(JSON.parse(params.get('user_tags')!)).toEqual([{ username: 'friend' }]);
    expect(params.get('location_id')).toBe('123');
    expect(params.get('is_ai_generated')).toBe('true');
  });

  it('does not tag stories', async () => {
    await send({ ...settings, post_type: 'story' }, [png]);
    const params = containers()[0].url.searchParams;
    expect(params.has('user_tags')).toBe(false);
    expect(params.has('location_id')).toBe(false);
  });
});

describe('YouTube', () => {
  const send = async (settings: any) => {
    mockFetch(() => ({}));
    const [response] = await new YoutubeProvider().postPending(
      'id',
      'token',
      post({ title: 'title', type: 'public', ...settings }, [mp4]),
      integration
    );
    return { response, body: calls.find((c) => c.method === 'POST')!.body };
  };

  it.each(['made_with_ai', 'containsSyntheticMedia'])('labels AI content from %s', async (field) => {
    const { body } = await send({ [field]: true });
    expect(body.status.containsSyntheticMedia).toBe(true);
  });

  it('sends category, language and playlist only when set', async () => {
    const empty = await send({});
    expect(empty.body.status).not.toHaveProperty('containsSyntheticMedia');
    expect(empty.body.snippet).not.toHaveProperty('categoryId');

    calls = [];
    const { body, response } = await send({ categoryId: '28', defaultLanguage: 'ko', playlistId: 'PL1' });
    expect(body.snippet).toMatchObject({ categoryId: '28', defaultLanguage: 'ko' });
    expect(response.pendingData).toMatchObject({ playlistId: 'PL1' });
  });
});
