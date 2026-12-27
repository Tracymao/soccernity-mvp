import {  } from 'class-validator';
import { IsSafeEmail } from '../../../../email-address/safe-email';

// CH-H34 (POST /auth/guardian-consent/reinstate/request): the MINOR's email, like withdraw/request.
export class RequestReinstatementDto {
  @IsSafeEmail()
  email!: string;
}
