import { IsEmail } from 'class-validator';

// CH-H34 (POST /auth/guardian-consent/reinstate/request): the MINOR's email, like withdraw/request.
export class RequestReinstatementDto {
  @IsEmail()
  email!: string;
}
