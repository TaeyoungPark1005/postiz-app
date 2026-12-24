import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import { Organization, User } from '@prisma/client';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { MediaService } from '@gitroom/nestjs-libraries/database/prisma/media/media.service';
import { ApiTags } from '@nestjs/swagger';
import handleR2Upload from '@gitroom/nestjs-libraries/upload/r2.uploader';
import { FileInterceptor } from '@nestjs/platform-express';
import { streamUploadOptions } from '@gitroom/nestjs-libraries/upload/multer.stream.engine';
import { SubscriptionService } from '@gitroom/nestjs-libraries/database/prisma/subscriptions/subscription.service';
import { UploadFactory } from '@gitroom/nestjs-libraries/upload/upload.factory';
import { SaveMediaInformationDto } from '@gitroom/nestjs-libraries/dtos/media/save.media.information.dto';
import { VideoDto } from '@gitroom/nestjs-libraries/dtos/videos/video.dto';
import { VideoFunctionDto } from '@gitroom/nestjs-libraries/dtos/videos/video.function.dto';
import {
  CaptionUploadService,
  captionUploadOptions,
} from '@gitroom/nestjs-libraries/upload/captions/caption-upload.service';

@ApiTags('Media')
@Controller('/media')
export class MediaController {
  private storage = UploadFactory.createStorage();
  constructor(
    private _mediaService: MediaService,
    private _subscriptionService: SubscriptionService,
    private _captionUploadService: CaptionUploadService
  ) {}

  @Delete('/:id')
  deleteMedia(
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
    @Param('id') id: string,
    @Query('workspaceId') workspaceId?: string
  ) {
    return this._mediaService.deleteMedia(org, user, id, workspaceId);
  }

  @Post('/generate-video')
  generateVideo(
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
    @Body() body: VideoDto
  ) {
    console.log('hello');
    return this._mediaService.generateVideo(org, body, user, body.workspaceId);
  }

  @Post('/generate-image')
  async generateImage(
    @GetOrgFromRequest() org: Organization,
    @Req() req: Request,
    @Body('prompt') prompt: string,
    isPicturePrompt = false
  ) {
    const total = await this._subscriptionService.checkCredits(org);
    if (process.env.STRIPE_PUBLISHABLE_KEY && total.credits <= 0) {
      return false;
    }

    try {
      const image = await this._mediaService.generateImage(
        prompt,
        org,
        isPicturePrompt
      );

      // only the design editor calls this route directly, and it keeps the
      // image on its canvas until the design is saved
      if (!isPicturePrompt) {
        await this._subscriptionService.setCreditSource(
          org.id,
          image.creditId,
          'design_editor'
        );
      }

      return {
        output: 'data:image/png;base64,' + image.output,
        creditId: image.creditId,
      };
    } catch (err) {
      // the last credit went to a request that was running at the same moment
      if (err instanceof HttpException && err.getStatus() === 402) {
        return false;
      }
      throw err;
    }
  }

  @Post('/generate-image-with-prompt')
  async generateImageFromText(
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
    @Req() req: Request,
    @Body('prompt') prompt: string,
    @Body('workspaceId') workspaceId?: string
  ) {
    const image = await this.generateImage(org, req, prompt, true);
    if (!image) {
      return false;
    }

    const file = await this.storage.uploadSimple(image.output);
    const fileName = file.split('/').pop();
    if (!fileName) {
      throw new HttpException('Upload location is missing', 400);
    }

    const media = await this._mediaService.saveFileForUser(
      org,
      user,
      fileName,
      file,
      undefined,
      workspaceId
    );
    await this._subscriptionService.linkCreditsToMedia(
      org.id,
      [image.creditId],
      media.id
    );

    return media;
  }

  @Post('/upload-server')
  @UseInterceptors(FileInterceptor('file', streamUploadOptions()))
  async uploadServer(
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
    @UploadedFile() file: Express.Multer.File,
    @Body('workspaceId') workspaceId?: string
  ) {
    if (!file) {
      throw new BadRequestException('No file provided');
    }
    return this._mediaService.saveFileForUser(
      org,
      user,
      file.filename,
      file.path,
      file.originalname,
      workspaceId
    );
  }

  @Post('/upload-caption')
  @UseInterceptors(FileInterceptor('file', captionUploadOptions))
  uploadCaption(@UploadedFile('file') file: Express.Multer.File) {
    return this._captionUploadService.upload(file);
  }

  @Post('/information')
  saveMediaInformation(
    @GetOrgFromRequest() org: Organization,
    @Body() body: SaveMediaInformationDto
  ) {
    return this._mediaService.saveMediaInformation(org.id, body);
  }

  @Post('/upload-simple')
  @UseInterceptors(FileInterceptor('file', streamUploadOptions()))
  async uploadSimple(
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
    @UploadedFile('file') file: Express.Multer.File,
    @Body('preventSave') preventSave: string = 'false',
    @Body('creditIds') creditIds?: string,
    @Body('workspaceId') workspaceId?: string
  ) {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    if (preventSave === 'true') {
      return { path: file.path };
    }

    const media = await this._mediaService.saveFileForUser(
      org,
      user,
      file.filename,
      file.path,
      file.originalname,
      workspaceId
    );

    // the AI images the design editor generated and kept in this design
    if (creditIds) {
      await this._subscriptionService.linkCreditsToMedia(
        org.id,
        creditIds.split(','),
        media.id
      );
    }

    return media;
  }

  @Post('/:endpoint')
  async uploadFile(
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
    @Req() req: Request,
    @Res() res: Response,
    @Param('endpoint') endpoint: string
  ) {
    const upload = await handleR2Upload(endpoint, req, res, org.id);
    // a rejected or failed completion has already answered with its own status
    if (endpoint !== 'complete-multipart-upload' || res.headersSent) {
      return upload;
    }

    const location =
      typeof upload === 'object' && upload !== null && 'Location' in upload
        ? String(upload.Location || '')
        : '';
    const name = location.split('/').pop();
    if (!name) {
      throw new HttpException('Upload location is missing', 400);
    }
    const originalName = req.body?.file?.name;
    const workspaceId = req.body?.file?.meta?.workspaceId;

    const saveFile = await this._mediaService.saveUploadedFileForUser(
      org,
      user,
      name,
      location,
      originalName || undefined,
      workspaceId
    );

    res.status(200).json({ ...upload, saved: saveFile });
  }

  @Get('/:id/status')
  getMediaStatus(
    @GetOrgFromRequest() org: Organization,
    @Param('id') id: string
  ) {
    return this._mediaService.getMediaStatus(org.id, id);
  }

  @Get('/')
  getMedia(
    @GetOrgFromRequest() org: Organization,
    @GetUserFromRequest() user: User,
    @Query('page') page: number,
    @Query('search') search?: string,
    @Query('workspaceId') workspaceId?: string
  ) {
    return this._mediaService.getMediaForUser(
      org,
      user,
      page,
      search,
      workspaceId
    );
  }

  @Get('/video-options')
  getVideos() {
    return this._mediaService.getVideoOptions();
  }

  @Post('/video/function')
  videoFunction(
    @Body() body: VideoFunctionDto
  ) {
    return this._mediaService.videoFunction(body.identifier, body.functionName, body.params);
  }

  @Get('/generate-video/:type/allowed')
  generateVideoAllowed(
    @GetOrgFromRequest() org: Organization,
    @Param('type') type: string
  ) {
    return this._mediaService.generateVideoAllowed(org, type);
  }
}
