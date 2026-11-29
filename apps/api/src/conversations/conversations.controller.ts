import { BadRequestException, Body, Controller, Get, Param, Post } from '@nestjs/common';
import type { ConversationDto, TurnResponseDto } from '@app/shared';
import { ConversationsService } from './conversations.service';
import { PostMessageSchema } from './dtos/post-message.dto';

@Controller('conversations')
export class ConversationsController {
  constructor(private readonly conversationsService: ConversationsService) {}

  @Post()
  create(): Promise<ConversationDto> {
    return this.conversationsService.create();
  }

  @Get(':id')
  get(@Param('id') id: string): Promise<ConversationDto> {
    return this.conversationsService.get(id);
  }

  @Post(':id/messages')
  postMessage(@Param('id') id: string, @Body() body: unknown): Promise<TurnResponseDto> {
    const parsed = PostMessageSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((i) => i.message));
    }
    return this.conversationsService.postMessage(id, parsed.data.content);
  }
}
