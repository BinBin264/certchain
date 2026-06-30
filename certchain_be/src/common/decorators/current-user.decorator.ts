import { createParamDecorator, ExecutionContext } from '@nestjs/common';

// Dùng thay cho @Request() req -> req.user
// Ví dụ: @CurrentUser() user: User
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);
