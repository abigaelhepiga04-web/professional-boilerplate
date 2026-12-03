import Joi from 'joi';

const dateOnlySchema = Joi.string()
  .pattern(/^\d{4}-\d{2}-\d{2}$/)
  .allow(null, '')
  .messages({
    'string.pattern.base': 'Due date must be a valid YYYY-MM-DD date',
  });

const descriptionSchema = Joi.string()
  .max(5000)
  .allow(null, '')
  .messages({
    'string.max': 'Description must not exceed 5000 characters',
  });

export const taskIdParamSchema = Joi.object({
  id: Joi.number().integer().positive().required().messages({
    'number.base': 'Task ID must be a valid number',
    'number.integer': 'Task ID must be a valid number',
    'number.positive': 'Task ID must be a positive number',
    'any.required': 'Task ID is required',
  }),
});

export const listTasksQuerySchema = Joi.object({
  status: Joi.string().valid('all', 'pending', 'done', 'disabled').optional(),
  priority: Joi.string().valid('all', 'low', 'medium', 'high').optional(),
  userId: Joi.alternatives()
    .try(Joi.number().integer().positive(), Joi.valid('all'))
    .optional(),
  accountState: Joi.string().valid('all', 'active', 'disabled').optional(),
  search: Joi.string().trim().max(255).allow('').optional(),
});

export const createTaskSchema = Joi.object({
  title: Joi.string()
    .trim()
    .min(1)
    .max(255)
    .required()
    .messages({
      'string.empty': 'Task title is required',
      'string.min': 'Task title is required',
      'string.max': 'Task title must not exceed 255 characters',
      'any.required': 'Task title is required',
    }),

  description: descriptionSchema.optional(),

  priority: Joi.string()
    .valid('low', 'medium', 'high')
    .default('medium')
    .messages({
      'any.only': 'Priority must be low, medium, or high',
    }),

  status: Joi.string()
    .valid('pending', 'done')
    .default('pending')
    .messages({
      'any.only': 'Status must be pending or done',
    }),

  dueDate: dateOnlySchema.optional(),

  assigneeId: Joi.number()
    .integer()
    .positive()
    .allow(null)
    .optional()
    .messages({
      'number.base': 'Assignee ID must be a valid user ID',
      'number.integer': 'Assignee ID must be a valid user ID',
      'number.positive': 'Assignee ID must be a valid user ID',
    }),
});

export const updateTaskSchema = Joi.object({
  title: Joi.string()
    .trim()
    .min(1)
    .max(255)
    .messages({
      'string.empty': 'Task title cannot be empty',
      'string.min': 'Task title cannot be empty',
      'string.max': 'Task title must not exceed 255 characters',
    }),

  description: descriptionSchema,

  priority: Joi.string()
    .valid('low', 'medium', 'high')
    .messages({
      'any.only': 'Priority must be low, medium, or high',
    }),

  status: Joi.string()
    .valid('pending', 'done')
    .messages({
      'any.only': 'Status must be pending or done',
    }),

  dueDate: dateOnlySchema,

  userId: Joi.number()
    .integer()
    .positive()
    .allow(null)
    .messages({
      'number.base': 'Assigned user ID must be a valid user ID',
      'number.integer': 'Assigned user ID must be a valid user ID',
      'number.positive': 'Assigned user ID must be a valid user ID',
    }),

  isDisabled: Joi.boolean(),
}).min(1);