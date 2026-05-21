package com.example.demo.scheduler;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.logging.Logger;

@Component
public class DatabasePingScheduler {

    private static final Logger logger = Logger.getLogger(DatabasePingScheduler.class.getName());

    @Autowired
    private JdbcTemplate jdbcTemplate;

    // Run every 6 hours (6 * 60 * 60 * 1000 milliseconds)
    @Scheduled(fixedRate = 21600000)
    public void pingDatabase() {
        try {
            logger.info("Executing database keep-alive ping...");
            Integer result = jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            logger.info("Database ping successful! Response: " + result);
        } catch (Exception e) {
            logger.severe("Database ping failed: " + e.getMessage());
        }
    }
}
