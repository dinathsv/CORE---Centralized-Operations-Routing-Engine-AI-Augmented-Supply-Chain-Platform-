package com.core.orders.service;

import com.core.orders.model.Order;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

@Component
public class InventoryClient {
    private final RestClient client;

    public InventoryClient(@Value("${INVENTORY_SERVICE_URL:http://localhost:8081}") String url) {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(2000);
        factory.setReadTimeout(5000);
        client = RestClient.builder().baseUrl(url).requestFactory(factory).build();
    }

    record Product(long id) {}
    record Decision(Long itemId, String sku, int quantity, String state) {}

    public long resolve(String sku) {
        try {
            Product product = client.get().uri("/internal/items?sku={sku}", sku)
                    .retrieve().body(Product.class);
            if (product == null || product.id() <= 0) throw new RestClientException("Missing product ID");
            return product.id();
        } catch (RestClientException error) {
            throw failure(error);
        }
    }

    public void apply(Order order, Order.OrderStatus target) {
        String state = switch (target) {
            case CONFIRMED -> "RESERVED";
            case CANCELLED -> "RELEASED";
            case SHIPPED -> "SHIPPED";
            default -> throw new IllegalArgumentException("No stock action for " + target);
        };
        try {
            client.put().uri("/internal/allocations/{id}", order.getId())
                    .body(new Decision(order.getItemId(), order.getSku(), order.getQuantity(), state))
                    .retrieve().toBodilessEntity();
        } catch (RestClientException error) {
            throw failure(error);
        }
    }

    private ResponseStatusException failure(RestClientException error) {
        if (error instanceof RestClientResponseException response) {
            if (response.getStatusCode().value() == 404) {
                return new ResponseStatusException(HttpStatus.CONFLICT, "Choose an existing inventory SKU.");
            }
            if (response.getStatusCode().value() == 409) {
                ProblemDetail problem = response.getResponseBodyAs(ProblemDetail.class);
                return new ResponseStatusException(HttpStatus.CONFLICT,
                        problem == null ? "Stock conflict. Refresh and retry." : problem.getDetail());
            }
        }
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Could not verify inventory. Retry the same action when the service is available.", error);
    }
}
