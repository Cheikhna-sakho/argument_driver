import { BadRequestException, Body, Controller, Get, Param, Post } from '@nestjs/common';
import type { ConversationDto, TurnResponseDto } from '@app/shared';
import { z } from 'zod';
import { ConversationService } from './conversation.service';

const PostMessageBodySchema = z.object({
  content: z.string().trim().min(1).max(4000),
});

@Controller('conversations')
export class ConversationController {
  constructor(private readonly conversations: ConversationService) {}

  @Post()
  create(): Promise<ConversationDto> {
    return this.conversations.create();
  }

  @Get(':id')
  get(@Param('id') id: string): Promise<ConversationDto> {
    return this.conversations.get(id);
  }

  @Post(':id/messages')
  postMessage(@Param('id') id: string, @Body() body: unknown): Promise<TurnResponseDto> {
    const parsed = PostMessageBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((i) => i.message));
    }
    return this.conversations.postMessage(id, parsed.data.content);
  }
}
