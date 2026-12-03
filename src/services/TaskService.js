export const TaskService = {
    tasks: [],

    runBackgroundTask: (name, description, userEmail, callback) => {
        const taskId = `task-${Date.now()}`;
        const newTask = {
            id: taskId,
            name,
            description,
            status: 'processing',
            startTime: new Date().toISOString(),
            userEmail
        };

        TaskService.tasks.push(newTask);

        // Simulate background processing (10 seconds)
        setTimeout(() => {
            const taskIndex = TaskService.tasks.findIndex(t => t.id === taskId);
            if (taskIndex !== -1) {
                TaskService.tasks[taskIndex].status = 'completed';
                TaskService.tasks[taskIndex].endTime = new Date().toISOString();

                console.log(`[TaskService] Task ${name} completed. Sending email to ${userEmail}...`);

                // Simulate "Email Sent" notification to user
                if (callback) callback(TaskService.tasks[taskIndex]);
            }
        }, 10000);

        return newTask;
    },

    getTasks: () => TaskService.tasks
};
